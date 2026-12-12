import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { UPLOAD_DIR } from "@/lib/storage";

const MAX_BYTES = 8 * 1024 * 1024;
const AVATAR_PREFIX = "/api/v1/avatars/";

async function readLimited(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** Foto de perfil: cuerpo = imagen en crudo (JPG, PNG o WebP, máx. 8 MB). Se recorta a 480×480 y se guarda sin metadatos. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  if (!req.body) return Response.json({ error: "Falta la imagen" }, { status: 400 });
  const raw = await readLimited(req.body);
  if (!raw) return Response.json({ error: "La imagen supera los 8 MB" }, { status: 413 });

  let out: Buffer;
  try {
    const img = sharp(raw, { limitInputPixels: 40_000_000 });
    const meta = await img.metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
      return Response.json({ error: "Formato no permitido. Usá JPG, PNG o WebP." }, { status: 415 });
    }
    out = await img.rotate().resize(480, 480, { fit: "cover", position: "attention" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  } catch {
    return Response.json({ error: "No pudimos leer la imagen" }, { status: 415 });
  }

  const file = `${user.id}-${randomBytes(6).toString("hex")}.jpg`;
  const dir = path.join(UPLOAD_DIR, "avatars");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), out);

  const prev = await db.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
  await db.user.update({ where: { id: user.id }, data: { avatarUrl: AVATAR_PREFIX + file } });
  if (prev?.avatarUrl?.startsWith(AVATAR_PREFIX)) {
    await unlink(path.join(dir, path.basename(prev.avatarUrl))).catch(() => {});
  }
  return Response.json({ avatarUrl: AVATAR_PREFIX + file });
}
