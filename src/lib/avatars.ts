import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "./db";
import { UPLOAD_DIR } from "./storage";

export const AVATAR_PREFIX = "/api/v1/avatars/";
export const AVATAR_MAX_BYTES = 8 * 1024 * 1024;

export class AvatarError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Recorta la imagen a 480×480 (JPG sin metadatos), la guarda y la deja como foto del usuario. Borra la foto anterior. */
export async function saveAvatar(userId: string, raw: Buffer): Promise<string> {
  let out: Buffer;
  try {
    const img = sharp(raw, { limitInputPixels: 40_000_000 });
    const meta = await img.metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
      throw new AvatarError("Formato no permitido. Usá JPG, PNG o WebP.", 415);
    }
    out = await img.rotate().resize(480, 480, { fit: "cover", position: "attention" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  } catch (e) {
    if (e instanceof AvatarError) throw e;
    throw new AvatarError("No pudimos leer la imagen", 415);
  }

  const file = `${userId}-${randomBytes(6).toString("hex")}.jpg`;
  const dir = path.join(UPLOAD_DIR, "avatars");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), out);

  const prev = await db.user.findUnique({ where: { id: userId }, select: { avatarUrl: true } });
  await db.user.update({ where: { id: userId }, data: { avatarUrl: AVATAR_PREFIX + file } });
  if (prev?.avatarUrl?.startsWith(AVATAR_PREFIX)) {
    await unlink(path.join(dir, path.basename(prev.avatarUrl))).catch(() => {});
  }
  return AVATAR_PREFIX + file;
}
