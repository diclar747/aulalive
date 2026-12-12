import { getUser } from "@/lib/auth";
import { classroomAccess } from "@/lib/classroom";
import { db } from "@/lib/db";
import { classifyFile, safeName, saveStream, UploadError } from "@/lib/storage";

const MAX_CLASS_BYTES = Number(process.env.MAX_CLASS_UPLOAD_MB || 1024) * 1024 * 1024;

/**
 * Subida de archivos del aula. El cuerpo es el archivo en crudo (streaming a disco, sin cargarlo en memoria).
 * Encabezados: x-file-name (codificado con encodeURIComponent), content-type. Query: ?purpose=chat|board&duration=ms
 */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/classrooms/[id]/files">) {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const access = await classroomAccess(id, user);
  if (!access.ok) return Response.json({ error: access.reason }, { status: 403 });
  if (access.role === "OBSERVER") return Response.json({ error: "Modo observador" }, { status: 403 });

  const url = new URL(req.url);
  const purpose = url.searchParams.get("purpose") === "board" ? "board" : "chat";
  if (purpose === "board" && access.role !== "TEACHER") {
    const p = await db.classroomParticipant.findUnique({ where: { bookingId_userId: { bookingId: id, userId: user.id } } });
    if (!p?.canDraw) return Response.json({ error: "El profesor no habilitó la pizarra para alumnos" }, { status: 403 });
  }

  let name = "archivo";
  try { name = safeName(decodeURIComponent(req.headers.get("x-file-name") ?? "archivo")); } catch {}
  const type = classifyFile(name, req.headers.get("content-type") ?? "");
  if (!type) return Response.json({ error: "Tipo de archivo no permitido. Podés enviar imágenes, videos, audios, PDF y documentos de Office." }, { status: 415 });
  if (purpose === "board" && type.kind !== "IMAGE") return Response.json({ error: "En la pizarra solo se pueden insertar imágenes" }, { status: 415 });
  if (!req.body) return Response.json({ error: "Archivo vacío" }, { status: 400 });

  const used = await db.classroomFile.aggregate({ where: { bookingId: id }, _sum: { size: true } });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if ((used._sum.size ?? 0) + declared > MAX_CLASS_BYTES) return Response.json({ error: "Se alcanzó el espacio máximo de archivos de esta clase" }, { status: 413 });

  try {
    const saved = await saveStream(req.body, id);
    const duration = Number(url.searchParams.get("duration"));
    const file = await db.classroomFile.create({
      data: {
        bookingId: id, userId: user.id, name, mime: type.mime, size: saved.size, kind: type.kind, storageKey: saved.key,
        durationMs: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
      },
    });
    return Response.json({ id: file.id, name: file.name, mime: file.mime, size: file.size, kind: file.kind, url: `/api/v1/files/${file.id}` });
  } catch (e) {
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
