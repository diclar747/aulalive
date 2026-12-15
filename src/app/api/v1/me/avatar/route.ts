import { getUser } from "@/lib/auth";
import { AVATAR_MAX_BYTES, AvatarError, saveAvatar } from "@/lib/avatars";

async function readLimited(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > AVATAR_MAX_BYTES) { await reader.cancel(); return null; }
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
  try {
    return Response.json({ avatarUrl: await saveAvatar(user.id, raw) });
  } catch (e) {
    if (e instanceof AvatarError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
