import { getUser } from "@/lib/auth";
import { isClassMember } from "@/lib/classroom";
import { db } from "@/lib/db";
import { fileResponse } from "@/lib/storage";

const INLINE = /^(image\/(jpeg|png|gif|webp)|video\/(mp4|webm|quicktime)|audio\/|application\/pdf)/;

/** Descarga/visualización de un archivo del aula: solo para miembros de la clase. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/files/[id]">) {
  const user = await getUser();
  if (!user) return new Response("No autenticado", { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("No encontrado", { status: 404 });
  const file = await db.classroomFile.findUnique({ where: { id } });
  if (!file || !(await isClassMember(file.bookingId, user))) return new Response("No encontrado", { status: 404 });
  const download = new URL(req.url).searchParams.has("download");
  return fileResponse(req, file.storageKey, { mime: file.mime, name: file.name, inline: !download && INLINE.test(file.mime) });
}
