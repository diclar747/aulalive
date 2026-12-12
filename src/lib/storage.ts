import "server-only";
import { createReadStream, createWriteStream } from "fs";
import { mkdir, stat, unlink } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { randomUUID } from "crypto";

/** Almacenamiento local de archivos del aula. En producción puede reemplazarse por S3 manteniendo esta interfaz. */
export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "storage/uploads");
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB || 50) * 1024 * 1024;

/** Tipos permitidos (por extensión) → MIME real con el que se sirve y tipo de vista previa. */
const ALLOWED: Record<string, { mime: string; kind: "IMAGE" | "VIDEO" | "AUDIO" | "FILE" }> = {
  jpg: { mime: "image/jpeg", kind: "IMAGE" }, jpeg: { mime: "image/jpeg", kind: "IMAGE" }, png: { mime: "image/png", kind: "IMAGE" },
  gif: { mime: "image/gif", kind: "IMAGE" }, webp: { mime: "image/webp", kind: "IMAGE" }, heic: { mime: "image/heic", kind: "FILE" },
  mp4: { mime: "video/mp4", kind: "VIDEO" }, webm: { mime: "video/webm", kind: "VIDEO" }, mov: { mime: "video/quicktime", kind: "VIDEO" }, m4v: { mime: "video/mp4", kind: "VIDEO" },
  mp3: { mime: "audio/mpeg", kind: "AUDIO" }, m4a: { mime: "audio/mp4", kind: "AUDIO" }, aac: { mime: "audio/aac", kind: "AUDIO" }, wav: { mime: "audio/wav", kind: "AUDIO" },
  ogg: { mime: "audio/ogg", kind: "AUDIO" }, oga: { mime: "audio/ogg", kind: "AUDIO" }, opus: { mime: "audio/ogg", kind: "AUDIO" },
  pdf: { mime: "application/pdf", kind: "FILE" }, txt: { mime: "text/plain; charset=utf-8", kind: "FILE" }, csv: { mime: "text/csv; charset=utf-8", kind: "FILE" },
  doc: { mime: "application/msword", kind: "FILE" }, docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "FILE" },
  xls: { mime: "application/vnd.ms-excel", kind: "FILE" }, xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "FILE" },
  ppt: { mime: "application/vnd.ms-powerpoint", kind: "FILE" }, pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "FILE" },
  odt: { mime: "application/vnd.oasis.opendocument.text", kind: "FILE" }, ods: { mime: "application/vnd.oasis.opendocument.spreadsheet", kind: "FILE" },
  zip: { mime: "application/zip", kind: "FILE" }, rar: { mime: "application/vnd.rar", kind: "FILE" },
};

export function classifyFile(name: string, declaredMime: string) {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const known = ALLOWED[ext];
  if (known) {
    // Las notas de voz grabadas en el navegador llegan como webm/ogg/mp4 de audio
    if (declaredMime.startsWith("audio/") && (ext === "webm" || ext === "mp4")) return { mime: declaredMime.split(";")[0], kind: "AUDIO" as const };
    return known;
  }
  return null;
}

export function safeName(name: string) {
  const clean = name.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(-120);
  return clean || "archivo";
}

export class UploadError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Guarda el cuerpo de la petición en disco respetando el límite de tamaño. */
export async function saveStream(body: ReadableStream<Uint8Array>, folder: string) {
  const key = `${folder}/${randomUUID()}`;
  const full = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, key);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
  let size = 0;
  const out = createWriteStream(/*turbopackIgnore: true*/ full);
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_UPLOAD_BYTES) throw new UploadError(`El archivo supera el máximo de ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB`, 413);
      if (!out.write(value)) await new Promise<void>((r) => out.once("drain", () => r()));
    }
    await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())));
  } catch (e) {
    out.destroy();
    await unlink(/*turbopackIgnore: true*/ full).catch(() => {});
    reader.cancel().catch(() => {});
    throw e;
  }
  if (size === 0) {
    await unlink(/*turbopackIgnore: true*/ full).catch(() => {});
    throw new UploadError("El archivo está vacío");
  }
  return { key, size };
}

function fullPath(key: string) {
  const full = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, key);
  if (!full.startsWith(UPLOAD_DIR + path.sep)) throw new UploadError("Ruta inválida", 400);
  return full;
}

/** Respuesta con soporte de Range (necesario para adelantar video/audio, en especial en iPhone). */
export async function fileResponse(req: Request, key: string, opts: { mime: string; name: string; inline: boolean }) {
  const full = fullPath(key);
  const info = await stat(/*turbopackIgnore: true*/ full).catch(() => null);
  if (!info) return new Response("No encontrado", { status: 404 });
  const total = info.size;
  const headers: Record<string, string> = {
    "content-type": opts.mime,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=86400",
    "x-content-type-options": "nosniff",
    // El visor de PDF del navegador no funciona dentro de un sandbox
    "content-security-policy": opts.mime === "application/pdf" ? "default-src 'none'; object-src 'self'" : "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "content-disposition": `${opts.inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(opts.name)}`,
  };
  const range = req.headers.get("range");
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : total - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : total - 1;
    start = Math.max(0, start);
    end = Math.min(end, total - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    const stream = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ full, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${total}`, "content-length": String(end - start + 1) } });
  }
  const stream = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ full)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "content-length": String(total) } });
}
