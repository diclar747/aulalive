"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Send, Smile, Paperclip, Mic, Trash2, Reply, Copy, X, Download, FileText, FileArchive, FileSpreadsheet, Film, Music, Image as ImageIcon, ArrowDown, EllipsisVertical, Play, Pause,
} from "lucide-react";

export type ChatFile = { id: string; name: string; mime: string; size: number; kind: "IMAGE" | "VIDEO" | "AUDIO" | "FILE"; durationMs: number | null; url: string };
export type ChatMsg = {
  id: number; kind: string; body: string; name: string; userId: string | null; at: string; deleted: boolean;
  file: ChatFile | null;
  replyTo: { id: number; name: string; body: string; fileKind: string | null; fileName: string | null } | null;
  reactions: { emoji: string; users: string[] }[];
};
export type UploadFn = (file: File, opts: { purpose: "chat" | "board"; durationMs?: number; onProgress?: (p: number) => void; signal?: AbortSignal }) => Promise<ChatFile>;

const QUICK = ["👍", "❤️", "😂", "😮", "👏", "🙏"];
const EMOJIS: [string, string, string[]][] = [
  ["😀", "Caras", "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤯 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 🤬".split(" ")],
  ["👍", "Gestos", "👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🙏 ✍️ 💪 🧠 👀 👂 🫶 🤝 💁 🙋 🙆 🙅 🤷 🤦".split(" ")],
  ["📚", "Estudio", "📚 📖 📝 ✏️ 🖊️ 📐 📏 🧮 🔬 🔭 🧪 🧬 🧫 🌍 🗺️ 🎓 🏫 🧑‍🏫 👩‍🏫 👨‍🏫 🧑‍🎓 💻 🖥️ ⌨️ 🖱️ 📱 📊 📈 📉 🗂️ 📎 📌 📅 ⏰ ⏳ 💡 🔍 🎯 🏆 🥇 🎵 🎨 ⚽ 🏀".split(" ")],
  ["❤️", "Símbolos", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💯 ✅ ☑️ ✔️ ❌ ❎ ❓ ❗ ‼️ ⁉️ ⭐ 🌟 ✨ ⚡ 🔥 💥 🎉 🎊 🚀 💬 💭 ➕ ➖ ✖️ ➗ 🟰 ♾️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪".split(" ")],
];

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const fmtDur = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("es-PY", { timeZone: "America/Asuncion", hour: "2-digit", minute: "2-digit" });
const initials = (n: string) => n.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
const FILE_LABEL: Record<string, string> = { IMAGE: "📷 Foto", VIDEO: "🎬 Video", AUDIO: "🎤 Audio", FILE: "📄 Archivo" };

function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline decoration-white/50 underline-offset-2 hover:decoration-white">{p}</a> : <span key={i}>{p}</span>,
      )}
    </>
  );
}

function FileGlyph({ f, className }: { f: { name: string; kind: string }; className?: string }) {
  if (f.kind === "VIDEO") return <Film className={className} />;
  if (f.kind === "AUDIO") return <Music className={className} />;
  if (f.kind === "IMAGE") return <ImageIcon className={className} />;
  if (/\.(zip|rar)$/i.test(f.name)) return <FileArchive className={className} />;
  if (/\.(xlsx?|csv|ods)$/i.test(f.name)) return <FileSpreadsheet className={className} />;
  return <FileText className={className} />;
}

/** Reproductor compacto para notas de voz y audios. */
function AudioPlayer({ src, durationMs, mine }: { src: string; durationMs: number | null; mine: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState((durationMs ?? 0) / 1000);
  return (
    <div className="flex w-60 max-w-full items-center gap-2 py-1">
      <button type="button" aria-label={playing ? "Pausar" : "Reproducir"} onClick={() => (ref.current?.paused ? ref.current.play() : ref.current?.pause())}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${mine ? "bg-white text-brand-700" : "bg-brand-500 text-white"}`}>
        {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
      </button>
      <input type="range" min={0} max={dur || 1} step={0.1} value={t} aria-label="Posición"
        onChange={(e) => { if (ref.current) ref.current.currentTime = Number(e.target.value); setT(Number(e.target.value)); }}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-white" />
      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums opacity-80">{fmtDur((playing || t ? t : dur) * 1000)}</span>
      <audio ref={ref} src={src} preload="metadata"
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDur(d); }}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setT(0); }} />
    </div>
  );
}

function Attachment({ f, mine, onOpenImage }: { f: ChatFile; mine: boolean; onOpenImage: (f: ChatFile) => void }) {
  if (f.kind === "IMAGE") {
    return (
      <button type="button" onClick={() => onOpenImage(f)} className="block overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={f.url} alt={f.name} loading="lazy" className="max-h-64 w-auto max-w-full rounded-xl bg-black/20 object-contain" />
      </button>
    );
  }
  if (f.kind === "VIDEO") return <video src={f.url} controls playsInline preload="metadata" className="max-h-64 w-full rounded-xl bg-black" />;
  if (f.kind === "AUDIO") return <AudioPlayer src={f.url} durationMs={f.durationMs} mine={mine} />;
  return (
    <a href={`${f.url}${f.mime === "application/pdf" ? "" : "?download"}`} target="_blank" rel="noopener noreferrer"
      className={`flex w-64 max-w-full items-center gap-3 rounded-xl p-2.5 ${mine ? "bg-white/15 hover:bg-white/20" : "bg-white/10 hover:bg-white/15"}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15"><FileGlyph f={f} className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{f.name}</span>
        <span className="block text-[11px] opacity-75">{fmtSize(f.size)} · {f.name.split(".").pop()?.toUpperCase()}</span>
      </span>
      <Download className="h-4 w-4 shrink-0 opacity-80" />
    </a>
  );
}

type Pending = { key: string; name: string; progress: number; error?: string; abort: AbortController };

export function ChatPanel({
  messages, me, isTeacher, canSend, typing, post, upload, onError, active,
}: {
  messages: ChatMsg[];
  me: { id: string; name: string };
  isTeacher: boolean;
  canSend: boolean;
  typing: string[];
  post: (body: unknown) => Promise<unknown>;
  upload: UploadFn;
  onError: (m: string) => void;
  active: boolean;
}) {
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [emojiTab, setEmojiTab] = useState(0);
  const [menu, setMenu] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [lightbox, setLightbox] = useState<ChatFile | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [flash, setFlash] = useState<number | null>(null);
  const [rec, setRec] = useState<{ start: number; elapsed: number } | null>(null);
  const recorder = useRef<{ mr: MediaRecorder; chunks: Blob[]; stream: MediaStream; cancel: boolean } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);

  /* ───── Desplazamiento ───── */
  const scrollToEnd = useCallback((smooth = true) => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);
  const lastId = messages[messages.length - 1]?.id;
  const lastMine = messages[messages.length - 1]?.userId === me.id;
  useEffect(() => {
    if (atBottom || lastMine) scrollToEnd();
  }, [lastId, lastMine, atBottom, scrollToEnd, pending.length, typing.length]);
  useEffect(() => {
    if (active) requestAnimationFrame(() => scrollToEnd(false));
  }, [active, scrollToEnd]);

  /* ───── Envío ───── */
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    setShowEmoji(false);
    const reply = replyTo?.id;
    setReplyTo(null);
    try {
      await post({ type: "chat", body, replyToId: reply });
    } catch (e) {
      setText(body);
      onError((e as Error).message);
    }
    inputRef.current?.focus();
  };

  const sendFiles = async (files: File[], durationMs?: number) => {
    if (!canSend) return;
    const reply = replyTo?.id;
    setReplyTo(null);
    const caption = files.length === 1 && !durationMs ? text.trim() : "";
    if (caption) setText("");
    await Promise.all(files.map(async (file, idx) => {
      const key = `${Date.now()}-${Math.random()}`;
      const abort = new AbortController();
      setPending((p) => [...p, { key, name: file.name, progress: 0, abort }]);
      try {
        const f = await upload(file, { purpose: "chat", durationMs, signal: abort.signal, onProgress: (pr) => setPending((p) => p.map((x) => (x.key === key ? { ...x, progress: pr } : x))) });
        await post({ type: "chat", body: idx === 0 ? caption : "", fileId: f.id, replyToId: idx === 0 ? reply : undefined });
        setPending((p) => p.filter((x) => x.key !== key));
      } catch (e) {
        if (abort.signal.aborted) setPending((p) => p.filter((x) => x.key !== key));
        else setPending((p) => p.map((x) => (x.key === key ? { ...x, error: (e as Error).message } : x)));
      }
    }));
  };

  const onTyping = (v: string) => {
    setText(v);
    const now = Date.now();
    if (v && now - lastTyping.current > 2500) {
      lastTyping.current = now;
      post({ type: "typing" }).catch(() => {});
    }
  };

  const insertEmoji = (e: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length, end = el?.selectionEnd ?? text.length;
    const v = text.slice(0, start) + e + text.slice(end);
    setText(v);
    try {
      const recent = JSON.parse(localStorage.getItem("aulalive:emojis") ?? "[]") as string[];
      localStorage.setItem("aulalive:emojis", JSON.stringify([e, ...recent.filter((x) => x !== e)].slice(0, 24)));
    } catch {}
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + e.length, start + e.length); });
  };
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    if (!showEmoji) return;
    try { setRecent(JSON.parse(localStorage.getItem("aulalive:emojis") ?? "[]")); } catch {}
  }, [showEmoji]);

  /* ───── Notas de voz ───── */
  const startRec = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { onError("Tu navegador no permite grabar audio."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const r = { mr, chunks: [] as Blob[], stream, cancel: false };
      recorder.current = r;
      mr.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data); };
      const start = Date.now();
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setRec(null);
        const ms = Date.now() - start;
        if (r.cancel || ms < 700) return;
        const mime = (mr.mimeType || type || "audio/webm").split(";")[0];
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
        sendFiles([new File(r.chunks, `nota-de-voz-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`, { type: mime })], ms);
      };
      mr.start(250);
      setRec({ start, elapsed: 0 });
    } catch {
      onError("No se pudo usar el micrófono. Revisá los permisos del navegador.");
    }
  };
  const stopRec = (cancel: boolean) => {
    const r = recorder.current;
    if (!r) return;
    r.cancel = cancel;
    if (r.mr.state !== "inactive") r.mr.stop();
  };
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => {
      const elapsed = Date.now() - rec.start;
      setRec((x) => (x ? { ...x, elapsed } : x));
      if (elapsed > 5 * 60_000) stopRec(false);
    }, 250);
    return () => clearInterval(t);
  }, [rec?.start, rec]);
  useEffect(() => () => { const r = recorder.current; if (r) { r.cancel = true; r.mr.stop(); } }, []);

  /* ───── Acciones de mensaje ───── */
  const react = (m: ChatMsg, emoji: string) => { setMenu(null); post({ type: "react", messageId: m.id, emoji }).catch((e) => onError(e.message)); };
  const remove = (m: ChatMsg) => {
    setMenu(null);
    if (confirm("¿Eliminar este mensaje para todos?")) post({ type: "delete", messageId: m.id }).catch((e) => onError(e.message));
  };
  const jumpTo = (id: number) => {
    const el = listRef.current?.querySelector(`[data-msg="${id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(id);
    setTimeout(() => setFlash(null), 1500);
  };

  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={(e) => { if (canSend && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
      onDragOver={(e) => { if (canSend && e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); sendFiles([...e.dataTransfer.files].slice(0, 10)); }}>

      {/* Mensajes */}
      <div ref={listRef} onScroll={(e) => { const el = e.currentTarget; setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80); }}
        className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 py-3" onClick={() => { setMenu(null); setShowEmoji(false); }}>
        {messages.length === 0 && <p className="mt-10 text-center text-xs text-slate-500">Todavía no hay mensajes. ¡Saludá a la clase! 👋</p>}
        {messages.map((m, i) => {
          if (m.kind === "SYSTEM") return <p key={m.id} data-msg={m.id} className="py-1.5 text-center text-[11px] text-slate-500">{m.body} · {fmtTime(m.at)}</p>;
          const mine = m.userId === me.id;
          const prev = messages[i - 1];
          const grouped = prev && prev.kind !== "SYSTEM" && prev.userId === m.userId && new Date(m.at).getTime() - new Date(prev.at).getTime() < 180_000;
          const canDelete = !m.deleted && (mine || isTeacher) && canSend;
          return (
            <div key={m.id} data-msg={m.id} className={`group flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${grouped ? "" : "pt-2"}`}>
              {!mine && (
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-electric-500 text-[10px] font-bold ${grouped ? "invisible" : ""}`}>{initials(m.name)}</span>
              )}
              <div className={`relative flex max-w-[82%] flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className={`rounded-2xl px-3 py-2 text-sm transition ${mine ? "rounded-br-md bg-brand-600" : "rounded-bl-md bg-white/10"} ${flash === m.id ? "ring-2 ring-amber-300" : ""}`}>
                  {!mine && !grouped && <p className="mb-0.5 text-[11px] font-semibold text-brand-200">{m.name}</p>}
                  {m.replyTo && (
                    <button type="button" onClick={() => jumpTo(m.replyTo!.id)} className={`mb-1.5 block w-full rounded-lg border-l-2 px-2 py-1 text-left text-xs ${mine ? "border-white/70 bg-white/15" : "border-brand-300 bg-black/20"}`}>
                      <span className="block font-semibold">{m.replyTo.name}</span>
                      <span className="line-clamp-2 opacity-80">{m.replyTo.body || (m.replyTo.fileKind ? FILE_LABEL[m.replyTo.fileKind] : "")}</span>
                    </button>
                  )}
                  {m.deleted ? (
                    <p className="italic opacity-60">🚫 Mensaje eliminado</p>
                  ) : (
                    <>
                      {m.file && <div className={m.body ? "mb-1.5" : ""}><Attachment f={m.file} mine={mine} onOpenImage={setLightbox} /></div>}
                      {m.body && <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><Linkified text={m.body} /></p>}
                    </>
                  )}
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>{fmtTime(m.at)}</p>
                </div>
                {m.reactions.length > 0 && (
                  <div className={`-mt-1.5 flex flex-wrap gap-1 ${mine ? "justify-end pr-2" : "pl-2"}`}>
                    {m.reactions.map((r) => (
                      <button key={r.emoji} type="button" onClick={() => canSend && react(m, r.emoji)} title={r.users.includes(me.id) ? "Quitar reacción" : "Reaccionar"}
                        className={`flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs ${r.users.includes(me.id) ? "border-brand-300 bg-brand-500/40" : "border-white/10 bg-navy-800"}`}>
                        {r.emoji}{r.users.length > 1 && <span className="text-[10px]">{r.users.length}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {menu === m.id && (
                  <div className={`absolute z-30 w-52 rounded-xl bg-white p-1.5 text-navy-900 shadow-2xl ${mine ? "right-0" : "left-0"} ${i > messages.length - 4 && i > 3 ? "bottom-full mb-1" : "top-full mt-1"}`} onClick={(e) => e.stopPropagation()}>
                    {canSend && !m.deleted && (
                      <div className="mb-1 flex justify-between border-b border-slate-100 pb-1">
                        {QUICK.map((q) => <button key={q} type="button" onClick={() => react(m, q)} className="rounded-lg p-1 text-lg hover:bg-slate-100">{q}</button>)}
                      </div>
                    )}
                    {canSend && !m.deleted && <MenuItem icon={Reply} label="Responder" onClick={() => { setReplyTo(m); setMenu(null); inputRef.current?.focus(); }} />}
                    {m.body && !m.deleted && <MenuItem icon={Copy} label="Copiar texto" onClick={() => { navigator.clipboard?.writeText(m.body); setMenu(null); }} />}
                    {m.file && !m.deleted && <MenuItem icon={Download} label="Descargar" onClick={() => { window.open(`${m.file!.url}?download`, "_blank"); setMenu(null); }} />}
                    {canDelete && <MenuItem icon={Trash2} label="Eliminar" danger onClick={() => remove(m)} />}
                  </div>
                )}
              </div>
              {!m.deleted && (
                <button type="button" aria-label="Opciones del mensaje" onClick={(e) => { e.stopPropagation(); setMenu(menu === m.id ? null : m.id); }}
                  className="mb-3 shrink-0 rounded-full p-1 text-slate-400 opacity-0 transition hover:bg-white/10 hover:text-white focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60">
                  <EllipsisVertical className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
        {pending.map((p) => (
          <div key={p.key} className="flex justify-end pt-2">
            <div className="w-56 rounded-2xl rounded-br-md bg-brand-600/60 px-3 py-2 text-xs">
              <p className="truncate font-semibold">{p.name}</p>
              {p.error ? (
                <p className="mt-1 text-rose-200">{p.error} <button className="ml-1 underline" onClick={() => setPending((x) => x.filter((y) => y.key !== p.key))}>Cerrar</button></p>
              ) : (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.round(p.progress * 100)}%` }} /></div>
                  <button aria-label="Cancelar subida" onClick={() => p.abort.abort()}><X className="h-3.5 w-3.5" /></button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {typing.length > 0 && (
        <p className="flex items-center gap-1.5 px-4 pb-1 text-[11px] text-slate-400">
          <span className="flex gap-0.5">{[0, 1, 2].map((d) => <span key={d} className="h-1 w-1 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d * 120}ms` }} />)}</span>
          {typing.join(", ")} {typing.length > 1 ? "están" : "está"} escribiendo…
        </p>
      )}

      {!atBottom && (
        <button onClick={() => scrollToEnd()} aria-label="Ir al último mensaje" className="absolute bottom-24 right-4 z-10 rounded-full bg-brand-600 p-2 shadow-lg"><ArrowDown className="h-4 w-4" /></button>
      )}

      {/* Composer */}
      {canSend && (
        <div className="relative border-t border-white/5 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {replyTo && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border-l-2 border-brand-400 bg-white/5 px-3 py-1.5 text-xs">
              <Reply className="h-3.5 w-3.5 shrink-0 text-brand-300" />
              <div className="min-w-0 flex-1"><p className="font-semibold text-brand-200">Respondiendo a {replyTo.userId === me.id ? "vos" : replyTo.name}</p><p className="truncate text-slate-400">{replyTo.body || (replyTo.file ? FILE_LABEL[replyTo.file.kind] : "")}</p></div>
              <button aria-label="Cancelar respuesta" onClick={() => setReplyTo(null)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
          )}
          {showEmoji && (
            <div className="absolute bottom-full left-2 right-2 z-30 mb-2 rounded-2xl bg-white p-2 text-navy-900 shadow-2xl">
              <div className="flex gap-1 border-b border-slate-100 pb-1.5">
                {recent.length > 0 && <button onClick={() => setEmojiTab(-1)} className={`rounded-lg px-2 py-1 text-xs font-semibold ${emojiTab === -1 ? "bg-brand-100 text-brand-700" : "text-slate-500"}`}>🕘</button>}
                {EMOJIS.map(([icon, label], i) => (
                  <button key={label} title={label} onClick={() => setEmojiTab(i)} className={`rounded-lg px-2 py-1 text-base ${emojiTab === i ? "bg-brand-100" : ""}`}>{icon}</button>
                ))}
                <button aria-label="Cerrar emojis" onClick={() => setShowEmoji(false)} className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
              </div>
              <div className="grid max-h-48 grid-cols-8 gap-0.5 overflow-y-auto pt-1.5 sm:grid-cols-9">
                {(emojiTab === -1 ? recent : EMOJIS[emojiTab][2]).map((e) => (
                  <button key={e} onClick={() => insertEmoji(e)} className="rounded-lg p-1 text-xl leading-none hover:bg-slate-100">{e}</button>
                ))}
              </div>
            </div>
          )}
          {rec ? (
            <div className="flex items-center gap-2">
              <button aria-label="Descartar nota de voz" onClick={() => stopRec(true)} className="rounded-full p-2.5 text-rose-300 hover:bg-white/10"><Trash2 className="h-5 w-5" /></button>
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" /> Grabando… <span className="ml-auto tabular-nums">{fmtDur(rec.elapsed)}</span>
              </div>
              <button aria-label="Enviar nota de voz" onClick={() => stopRec(false)} className="rounded-full bg-brand-600 p-2.5 hover:bg-brand-500"><Send className="h-5 w-5" /></button>
            </div>
          ) : (
            <div className="flex items-end gap-1.5">
              <button aria-label="Emojis" onClick={() => setShowEmoji((s) => !s)} className={`rounded-full p-2 hover:bg-white/10 ${showEmoji ? "text-brand-300" : "text-slate-300"}`}><Smile className="h-5 w-5" /></button>
              <button aria-label="Adjuntar archivo" title="Fotos, videos, audios y documentos (máx. 50 MB)" onClick={() => fileRef.current?.click()} className="rounded-full p-2 text-slate-300 hover:bg-white/10"><Paperclip className="h-5 w-5" /></button>
              <input ref={fileRef} type="file" multiple hidden
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv,.zip,.rar"
                onChange={(e) => { sendFiles([...(e.target.files ?? [])].slice(0, 10)); e.target.value = ""; }} />
              <textarea
                ref={inputRef}
                value={text}
                rows={1}
                maxLength={4000}
                aria-label="Mensaje"
                placeholder="Escribí un mensaje…"
                onChange={(e) => onTyping(e.target.value)}
                onPaste={(e) => {
                  const files = [...e.clipboardData.files];
                  if (files.length) { e.preventDefault(); sendFiles(files.slice(0, 10)); }
                }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                className="max-h-32 min-h-[40px] min-w-0 flex-1 resize-none rounded-2xl bg-white/10 px-3.5 py-2.5 text-sm leading-5 outline-none [field-sizing:content] placeholder:text-slate-500 focus:bg-white/15"
              />
              {text.trim() ? (
                <button aria-label="Enviar" onClick={send} className="rounded-full bg-brand-600 p-2.5 hover:bg-brand-500"><Send className="h-5 w-5" /></button>
              ) : (
                <button aria-label="Grabar nota de voz" title="Grabar nota de voz" onClick={startRec} className="rounded-full bg-white/10 p-2.5 hover:bg-white/20"><Mic className="h-5 w-5" /></button>
              )}
            </div>
          )}
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-2 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-400 bg-navy-900/90 text-sm font-semibold">
          <Paperclip className="mb-2 h-8 w-8 text-brand-300" /> Soltá para enviar
        </div>
      )}

      {lightbox && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-black/90" onClick={() => setLightbox(null)}>
          <div className="flex items-center justify-between p-3 text-sm">
            <span className="truncate">{lightbox.name}</span>
            <span className="flex gap-2">
              <a href={`${lightbox.url}?download`} onClick={(e) => e.stopPropagation()} className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label="Descargar"><Download className="h-5 w-5" /></a>
              <button className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label="Cerrar"><X className="h-5 w-5" /></button>
            </span>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightbox.url} alt={lightbox.name} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
          </div>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon: I, label, onClick, danger }: { icon: typeof Reply; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${danger ? "text-rose-600 hover:bg-rose-50" : "hover:bg-slate-100"}`}>
      <I className="h-4 w-4" /> {label}
    </button>
  );
}

/** Lista de todos los archivos compartidos en la clase. */
export function FilesPanel({ messages, onOpenImage }: { messages: ChatMsg[]; onOpenImage?: (f: ChatFile) => void }) {
  const [filter, setFilter] = useState<"ALL" | ChatFile["kind"]>("ALL");
  const files = messages.filter((m) => m.file && !m.deleted).reverse();
  const shown = files.filter((m) => filter === "ALL" || m.file!.kind === filter);
  const [lightbox, setLightbox] = useState<ChatFile | null>(null);
  const open = onOpenImage ?? setLightbox;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 overflow-x-auto p-2 text-xs">
        {([["ALL", "Todos"], ["IMAGE", "Fotos"], ["VIDEO", "Videos"], ["AUDIO", "Audios"], ["FILE", "Documentos"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${filter === k ? "bg-brand-600" : "bg-white/10 text-slate-300"}`}>{l}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {shown.length === 0 && <p className="mt-10 text-center text-xs text-slate-500">No hay archivos compartidos todavía.</p>}
        {shown.map((m) => {
          const f = m.file!;
          return (
            <div key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/5">
              {f.kind === "IMAGE" ? (
                <button onClick={() => open(f)} className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ) : (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10"><FileGlyph f={f} className="h-5 w-5 text-brand-200" /></span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="text-[11px] text-slate-400">{m.name} · {fmtTime(m.at)} · {fmtSize(f.size)}</p>
              </div>
              <a href={`${f.url}?download`} aria-label={`Descargar ${f.name}`} className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><Download className="h-4 w-4" /></a>
            </div>
          );
        })}
      </div>
      {lightbox && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4" onClick={() => setLightbox(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox.url} alt={lightbox.name} className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </div>
  );
}

