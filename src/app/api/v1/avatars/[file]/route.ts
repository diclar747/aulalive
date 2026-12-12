import { readFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/storage";

/** Fotos de perfil (públicas, como en cualquier perfil de profesor). El nombre es aleatorio, así que se cachean para siempre. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/avatars/[file]">) {
  const { file } = await ctx.params;
  if (!/^[0-9a-f-]{36}-[0-9a-f]{12}\.jpg$/.test(file)) return new Response("No encontrado", { status: 404 });
  try {
    const data = await readFile(path.join(UPLOAD_DIR, "avatars", file));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
