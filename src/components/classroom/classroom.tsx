"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, PenTool, MessageSquare, Users, PhoneOff, Radio, Wifi, WifiOff, CheckCircle2, LayoutGrid, Settings2, X, Paperclip,
} from "lucide-react";
import { Whiteboard, type BoardEvent, type BoardItem } from "./whiteboard";
import { ChatPanel, FilesPanel, type ChatFile, type ChatMsg, type UploadFn } from "./chat";
import { LogoMark } from "../ui";

type Participant = { userId: string; name: string; avatarUrl?: string | null; role: string; online: boolean; micOn: boolean; camOn: boolean; canDraw: boolean };
type Signal = { id: number; from: string; type: "description" | "candidate" | "bye"; payload: { session: string; description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } };

type Peer = { pc: RTCPeerConnection; session: string | null; makingOffer: boolean; ignoreOffer: boolean; stream: MediaStream };

const ICE: RTCConfiguration = {
  iceServers: process.env.NEXT_PUBLIC_STUN_URL ? [{ urls: process.env.NEXT_PUBLIC_STUN_URL }] : [{ urls: "stun:stun.l.google.com:19302" }],
};

function initials(n: string) {
  return n.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

function VideoTile({ stream, name, avatar, muted, mirrored, micOn, camOn, big, badge }: { stream: MediaStream | null; name: string; avatar?: string | null; muted?: boolean; mirrored?: boolean; micOn?: boolean; camOn?: boolean; big?: boolean; badge?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [hasVideo, setHasVideo] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    const check = () => setHasVideo(!!stream && stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled && !t.muted));
    check();
    const t = setInterval(check, 1000);
    return () => clearInterval(t);
  }, [stream]);
  const showVideo = hasVideo && camOn !== false;
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 to-brand-900 ${big ? "h-full w-full" : "aspect-video w-full"}`}>
      <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full object-cover ${mirrored ? "-scale-x-100" : ""} ${showVideo ? "" : "invisible"}`} />
      {!showVideo && (
        <div className="absolute inset-0 flex items-center justify-center">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className={`rounded-full object-cover ring-4 ring-white/15 ${big ? "h-28 w-28" : "h-14 w-14"}`} />
          ) : (
            <span className={`flex items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-electric-500 font-bold text-white ${big ? "h-24 w-24 text-3xl" : "h-12 w-12 text-base"}`}>{initials(name)}</span>
          )}
        </div>
      )}
      <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold text-white">
        {micOn === false ? <MicOff className="h-3 w-3 text-rose-400" /> : <Mic className="h-3 w-3" />} {name}
      </div>
      {badge && <span className="absolute right-1.5 top-1.5 rounded-md bg-coral-500 text-ink px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
    </div>
  );
}

export function Classroom({
  bookingId, me, title, teacherName, startAt, endAt, backHref,
}: { bookingId: string; me: { id: string; name: string; role: "TEACHER" | "STUDENT" | "OBSERVER" }; title: string; teacherName: string; startAt: string; endAt: string; backHref: string }) {
  const isTeacher = me.role === "TEACHER";
  const [session] = useState(() => crypto.randomUUID());
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [board, setBoard] = useState<BoardEvent[]>([]);
  const [canDraw, setCanDraw] = useState(isTeacher);
  const [status, setStatus] = useState<string>("CONFIRMED");
  const [ended, setEnded] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [view, setView] = useState<"board" | "video">("board");
  // En celulares no existe "compartir pantalla"; se decide en el cliente para no romper la hidratación
  const canShareScreen = useSyncExternalStore(noopSubscribe, () => !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices, () => false);
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => true);
  const [sideState, setSideState] = useState<"chat" | "files" | "people" | null>("chat");
  const [sheetOpen, setSheetOpen] = useState(false);
  // En escritorio el panel queda al costado; en celular se abre como hoja a pantalla completa
  const side = isDesktop || sheetOpen ? sideState : null;
  const setSide = (k: "chat" | "files" | "people" | null) => {
    setSideState(k);
    setSheetOpen(k !== null);
  };
  const [page, setPageState] = useState(0);
  const [following, setFollowing] = useState(true);
  const [teacherPage, setTeacherPage] = useState(0);
  const [typing, setTyping] = useState<string[]>([]);
  const [seenChat, setSeenChat] = useState(0);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [showDevices, setShowDevices] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [elapsed, setElapsed] = useState(0);

  const cursors = useRef({ chatSince: 0, board: 0, signal: -1 });
  const peers = useRef(new Map<string, Peer>());
  const localRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStreamTrack | null>(null);

  const post = useCallback(async (body: unknown) => {
    const r = await fetch(`/api/v1/classrooms/${bookingId}/events`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error ?? "Error");
    }
    return r.json();
  }, [bookingId]);

  const sendSignal = useCallback((to: string, kind: Signal["type"], payload: object) => {
    post({ type: "signal", to, kind, payload: { session, ...payload } }).catch(() => {});
  }, [post, session]);

  // ───── WebRTC (malla P2P, patrón "perfect negotiation") ─────
  const getPeer = useCallback((otherId: string, remoteSession: string | null) => {
    let p = peers.current.get(otherId);
    if (p && remoteSession && p.session && p.session !== remoteSession) {
      p.pc.close();
      peers.current.delete(otherId);
      p = undefined;
    }
    if (p) {
      if (remoteSession && !p.session) p.session = remoteSession;
      return p;
    }
    const pc = new RTCPeerConnection(ICE);
    const stream = new MediaStream();
    const peer: Peer = { pc, session: remoteSession, makingOffer: false, ignoreOffer: false, stream };
    peers.current.set(otherId, peer);
    pc.ontrack = (ev) => {
      stream.addTrack(ev.track);
      ev.track.onended = () => stream.removeTrack(ev.track);
      setRemoteStreams((s) => ({ ...s, [otherId]: stream }));
    };
    pc.onicecandidate = (ev) => { if (ev.candidate) sendSignal(otherId, "candidate", { candidate: ev.candidate.toJSON() }); };
    pc.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        sendSignal(otherId, "description", { description: pc.localDescription!.toJSON() });
      } catch {} finally { peer.makingOffer = false; }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") pc.restartIce();
    };
    // Enviar mis pistas actuales
    const local = localRef.current;
    if (local) for (const t of local.getTracks()) pc.addTrack(t, local);
    if (screenRef.current && local) {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) sender.replaceTrack(screenRef.current);
      else pc.addTrack(screenRef.current, local);
    }
    setRemoteStreams((s) => ({ ...s, [otherId]: stream }));
    return peer;
  }, [sendSignal]);

  const handleSignal = useCallback(async (s: Signal) => {
    if (s.type === "bye") {
      const p = peers.current.get(s.from);
      p?.pc.close();
      peers.current.delete(s.from);
      setRemoteStreams((r) => { const n = { ...r }; delete n[s.from]; return n; });
      return;
    }
    const peer = getPeer(s.from, s.payload.session);
    const pc = peer.pc;
    const polite = me.id > s.from;
    try {
      if (s.type === "description" && s.payload.description) {
        const d = s.payload.description;
        const collision = d.type === "offer" && (peer.makingOffer || pc.signalingState !== "stable");
        peer.ignoreOffer = !polite && collision;
        if (peer.ignoreOffer) return;
        await pc.setRemoteDescription(d);
        if (d.type === "offer") {
          await pc.setLocalDescription();
          sendSignal(s.from, "description", { description: pc.localDescription!.toJSON() });
        }
      } else if (s.type === "candidate" && s.payload.candidate) {
        try { await pc.addIceCandidate(s.payload.candidate); } catch (e) { if (!peer.ignoreOffer) console.warn(e); }
      }
    } catch (e) {
      console.warn("Señalización", e);
    }
  }, [getPeer, me.id, sendSignal]);

  const ensurePeers = useCallback((list: Participant[]) => {
    for (const p of list) {
      if (p.userId === me.id) continue;
      if (p.online && !peers.current.has(p.userId) && localRef.current && localRef.current.getTracks().length > 0) getPeer(p.userId, null);
      if (!p.online && peers.current.has(p.userId)) {
        peers.current.get(p.userId)!.pc.close();
        peers.current.delete(p.userId);
        setRemoteStreams((r) => { const n = { ...r }; delete n[p.userId]; return n; });
      }
    }
  }, [getPeer, me.id]);

  // ───── Polling de sincronización ─────
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const c = cursors.current;
        const r = await fetch(`/api/v1/classrooms/${bookingId}/sync?chatSince=${c.chatSince}&board=${c.board}&signal=${c.signal}`, { cache: "no-store" });
        const j = await r.json();
        if (!alive) return;
        if (r.status === 403) {
          setEnded(j.status === "COMPLETED" ? "La clase finalizó." : j.error ?? "Acceso no disponible.");
          return;
        }
        setConnected(true);
        if (j.chat.length) setChat((x) => mergeChat(x, j.chat));
        c.chatSince = j.serverTime;
        setTyping(j.typing ?? []);
        setTeacherPage(j.teacherPage ?? 0);
        if (j.board.length) { setBoard((x) => [...x, ...j.board]); c.board = j.board[j.board.length - 1].id; }
        if (j.signalCursor !== undefined) c.signal = j.signalCursor;
        for (const s of j.signals as Signal[]) { await handleSignal(s); c.signal = s.id; }
        setParticipants(j.participants);
        setCanDraw(j.me.canDraw);
        setStatus(j.status);
        ensurePeers(j.participants);
      } catch {
        if (alive) setConnected(false);
      }
      if (alive) timer = setTimeout(tick, 1000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [bookingId, handleSignal, ensurePeers]);

  // Despedida al salir
  useEffect(() => {
    const peerMap = peers.current;
    const bye = () => { for (const id of peerMap.keys()) sendSignal(id, "bye", {}); };
    window.addEventListener("beforeunload", bye);
    return () => {
      window.removeEventListener("beforeunload", bye);
      for (const p of peerMap.values()) p.pc.close();
      localRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [sendSignal]);


  useEffect(() => {
    const start = new Date(startAt).getTime();
    const t = setInterval(() => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000))), 1000);
    return () => clearInterval(t);
  }, [startAt]);

  // ───── Medios locales ─────
  const publishTrack = (track: MediaStreamTrack, stream: MediaStream) => {
    for (const [, p] of peers.current) {
      const sender = p.pc.getSenders().find((s) => s.track?.kind === track.kind || (!s.track && s.track === null));
      if (sender && sender.track?.kind === track.kind) sender.replaceTrack(track);
      else p.pc.addTrack(track, stream);
    }
  };

  const startMedia = async (kind: "audio" | "video", deviceId?: string) => {
    setMediaError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia(kind === "audio" ? { audio: deviceId ? { deviceId: { exact: deviceId } } : true } : { video: deviceId ? { deviceId: { exact: deviceId } } : { width: 1280, height: 720 } });
      const track = s.getTracks()[0];
      let local = localRef.current;
      if (!local) { local = new MediaStream(); localRef.current = local; }
      local.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.stop(); local!.removeTrack(t); });
      local.addTrack(track);
      setLocalStream(new MediaStream(local.getTracks()));
      if (!(kind === "video" && screenRef.current)) publishTrack(track, local);
      // conectar con quienes ya estén en línea
      ensurePeers(participants);
      setDevices(await navigator.mediaDevices.enumerateDevices());
      return true;
    } catch (e) {
      setMediaError(kind === "audio" ? "No se pudo acceder al micrófono. Revisá los permisos del navegador." : "No se pudo acceder a la cámara. Revisá los permisos del navegador.");
      console.warn(e);
      return false;
    }
  };

  const toggleMic = async () => {
    const t = localRef.current?.getAudioTracks()[0];
    let on = !micOn;
    if (on && !t) on = await startMedia("audio");
    else if (t) t.enabled = on;
    setMicOn(on);
    post({ type: "state", micOn: on, camOn }).catch(() => {});
  };

  const toggleCam = async () => {
    const t = localRef.current?.getVideoTracks()[0];
    let on = !camOn;
    if (on && !t) on = await startMedia("video");
    else if (t) t.enabled = on;
    setCamOn(on);
    if (on && view === "board" && !isTeacher) setView("board");
    post({ type: "state", micOn, camOn: on }).catch(() => {});
  };

  const toggleShare = async () => {
    if (sharing) {
      screenRef.current?.stop();
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = s.getVideoTracks()[0];
      screenRef.current = track;
      let local = localRef.current;
      if (!local) { local = new MediaStream(); localRef.current = local; }
      publishTrack(track, local);
      ensurePeers(participants);
      setSharing(true);
      setView("video");
      track.onended = () => {
        screenRef.current = null;
        setSharing(false);
        const cam = localRef.current?.getVideoTracks()[0];
        for (const [, p] of peers.current) {
          const sender = p.pc.getSenders().find((x) => x.track === track);
          if (sender) sender.replaceTrack(cam ?? null);
        }
      };
      post({ type: "chat", body: `🖥️ ${me.name} está compartiendo pantalla` }).catch(() => {});
    } catch {
      setMediaError("No se pudo compartir la pantalla.");
    }
  };

  const emitBoard = (pg: number, item: BoardItem) => {
    const temp: BoardEvent = { id: -Date.now(), page: pg, userId: me.id, data: item };
    setBoard((b) => [...b, temp]);
    post({ type: "board", page: pg, data: item })
      .then((r: { id: number }) => {
        setBoard((b) => b.filter((e) => e !== temp).concat({ ...temp, id: r.id }).sort((a, b2) => (a.id < 0 ? 1e15 : a.id) - (b2.id < 0 ? 1e15 : b2.id)));
        cursors.current.board = Math.max(cursors.current.board, 0);
      })
      .catch((e) => { setBoard((b) => b.filter((x) => x !== temp)); setMediaError(e.message); });
  };

  // Evitar duplicados: el polling trae también mis eventos ya agregados
  const boardEvents = useMemo(() => {
    const seen = new Set<string>();
    const out: BoardEvent[] = [];
    for (const e of board) {
      if (seen.has(e.data.uid)) continue;
      seen.add(e.data.uid);
      out.push(e);
    }
    return out;
  }, [board]);
  const pageCount = Math.max((!isTeacher && following ? teacherPage : page) + 1, teacherPage + 1, ...boardEvents.map((e) => e.page + 1), 1);

  /** Subida con progreso (XHR) al almacenamiento del aula. */
  const upload: UploadFn = useCallback((file, { purpose, durationMs, onProgress, signal }) => new Promise<ChatFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const q = new URLSearchParams({ purpose });
    if (durationMs) q.set("duration", String(Math.round(durationMs)));
    xhr.open("POST", `/api/v1/classrooms/${bookingId}/files?${q}`);
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let j: { error?: string } & Partial<ChatFile> = {};
      try { j = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(j as ChatFile);
      else reject(new Error(j.error ?? (xhr.status === 413 ? "El archivo es demasiado grande" : "No se pudo subir el archivo")));
    };
    xhr.onerror = () => reject(new Error("Error de red al subir el archivo"));
    xhr.onabort = () => reject(new Error("Subida cancelada"));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  }), [bookingId]);

  const uploadImage = useCallback(async (file: File) => (await upload(file, { purpose: "board" })).url, [upload]);

  // Páginas de la pizarra: el profesor anuncia su página y los alumnos lo siguen
  const setPage = (p: number) => {
    setPageState(p);
    if (isTeacher) post({ type: "page", page: p }).catch(() => {});
    else setFollowing(p === teacherPage);
  };
  const shownPage = !isTeacher && following ? teacherPage : page;

  // Mensajes no leídos
  const userMsgs = chat.filter((m) => m.kind === "USER" && m.userId !== me.id && !m.deleted);
  const lastUserMsgId = userMsgs.length ? userMsgs[userMsgs.length - 1].id : 0;
  if (side === "chat" && seenChat !== lastUserMsgId) setSeenChat(lastUserMsgId);
  const unread = side === "chat" ? 0 : userMsgs.filter((m) => m.id > seenChat).length;
  const fileCount = chat.filter((m) => m.file && !m.deleted).length;

  const endClass = async () => {
    if (!confirm("¿Finalizar la clase para todos? Se registrará la asistencia y se acreditará tu 80%.")) return;
    try {
      await post({ type: "end" });
      setEnded("Clase finalizada. Se acreditó tu 80% como saldo pendiente.");
    } catch (e) {
      setMediaError((e as Error).message);
    }
  };

  const students = participants.filter((p) => p.role === "STUDENT");
  const studentsCanDraw = students.some((s) => s.canDraw);
  const teacher = participants.find((p) => p.role === "TEACHER");
  const myAvatar = participants.find((p) => p.userId === me.id)?.avatarUrl ?? null;
  const others = participants.filter((p) => p.userId !== me.id && p.online);
  const mm = String(Math.floor(elapsed / 3600)).padStart(2, "0") + ":" + String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0") + ":" + String(elapsed % 60).padStart(2, "0");
  const live = status === "IN_PROGRESS" || (teacher?.online ?? false);

  if (ended) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950 p-6">
        <div className="card max-w-md p-8 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h1 className="mt-4 text-xl font-bold text-navy-900">{ended}</h1>
          <p className="mt-2 text-sm text-slate-500">{title} · {teacherName}</p>
          <Link href={backHref} className="btn btn-primary mt-6">Volver a mi panel</Link>
        </div>
      </div>
    );
  }

  const mainSpeaker = isTeacher ? null : teacher;
  const mainStream = mainSpeaker ? remoteStreams[mainSpeaker.userId] ?? null : null;

  const hasVideos = others.length > 0 || camOn || sharing;
  const sideTabs: [typeof side & string, string, number][] = [["chat", "Chat", unread], ["files", "Archivos", fileCount], ["people", "Personas", participants.filter((p) => p.online).length]];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-navy-950 text-white">
      {/* Barra superior */}
      <header className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link href={backHref} aria-label="Volver"><LogoMark className="h-7 w-7" /></Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="truncate text-[11px] text-slate-400">Prof. {teacherName} · {new Date(startAt).toLocaleTimeString("es-PY", { timeZone: "America/Asuncion", hour: "2-digit", minute: "2-digit" })}–{new Date(endAt).toLocaleTimeString("es-PY", { timeZone: "America/Asuncion", hour: "2-digit", minute: "2-digit" })}</p>
          </div>
          {live && <span className="flex shrink-0 items-center gap-1 rounded-md bg-rose-500 px-2 py-0.5 text-[11px] font-bold"><Radio className="h-3 w-3 animate-pulse-dot" /> En vivo</span>}
          <span className="hidden text-xs tabular-nums text-slate-400 sm:inline">{mm}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs">
          <span title={connected ? "Conectado" : "Reconectando…"} className={`flex items-center gap-1 rounded-md px-2 py-1 ${connected ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />} <span className="hidden sm:inline">{connected ? "Conectado" : "Reconectando…"}</span>
          </span>
          <span className="hidden rounded-md bg-white/10 px-2 py-1 sm:inline">{participants.filter((p) => p.online).length} en línea</span>
          {me.role === "OBSERVER" && <span className="rounded-md bg-amber-500/20 px-2 py-1 text-amber-300">Observador</span>}
        </div>
      </header>

      {mediaError && (
        <div className="flex items-center justify-between gap-2 bg-amber-500/15 px-4 py-1.5 text-xs text-amber-200">
          {mediaError} <button onClick={() => setMediaError(null)} aria-label="Cerrar aviso" className="font-bold">✕</button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {/* Columna de video (escritorio) */}
        <aside className="hidden w-44 shrink-0 flex-col gap-2 overflow-y-auto p-2 lg:flex xl:w-52">
          <VideoTile stream={localStream} avatar={myAvatar} name={`${me.name} (vos)`} muted mirrored={!sharing} micOn={micOn} camOn={camOn || sharing} badge={isTeacher ? "Profesor" : undefined} />
          {others.map((p) => (
            <VideoTile key={p.userId} stream={remoteStreams[p.userId] ?? null} avatar={p.avatarUrl} name={p.name} micOn={p.micOn} camOn={p.camOn} badge={p.role === "TEACHER" ? "Profesor" : undefined} />
          ))}
          {others.length === 0 && <p className="px-2 py-4 text-center text-[11px] text-slate-500">Esperando a los demás participantes…</p>}
        </aside>

        {/* Escenario principal */}
        <main className="flex min-w-0 flex-1 flex-col gap-2 p-2">
          {/* Tira de video (celular y tablet) */}
          {hasVideos && view === "board" && (
            <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto lg:hidden">
              <div className="w-28 shrink-0 sm:w-36"><VideoTile stream={localStream} avatar={myAvatar} name="Vos" muted mirrored={!sharing} micOn={micOn} camOn={camOn || sharing} /></div>
              {others.map((p) => (
                <div key={p.userId} className="w-28 shrink-0 sm:w-36"><VideoTile stream={remoteStreams[p.userId] ?? null} avatar={p.avatarUrl} name={p.name.split(" ")[0]} micOn={p.micOn} camOn={p.camOn} badge={p.role === "TEACHER" ? "Prof." : undefined} /></div>
              ))}
            </div>
          )}
          <div className="flex shrink-0 gap-1 self-start rounded-lg bg-white/5 p-1 text-xs">
            <button onClick={() => setView("board")} className={`flex items-center gap-1 rounded-md px-3 py-1.5 ${view === "board" ? "bg-white text-navy-900" : "text-slate-300"}`}><PenTool className="h-3.5 w-3.5" /> Pizarra</button>
            <button onClick={() => setView("video")} className={`flex items-center gap-1 rounded-md px-3 py-1.5 ${view === "video" ? "bg-white text-navy-900" : "text-slate-300"}`}><LayoutGrid className="h-3.5 w-3.5" /> Video</button>
          </div>
          <div className="min-h-0 flex-1">
            {view === "board" ? (
              <Whiteboard
                events={boardEvents}
                canDraw={canDraw && me.role !== "OBSERVER"}
                isTeacher={isTeacher}
                myId={me.id}
                onEmit={emitBoard}
                page={shownPage}
                setPage={setPage}
                pageCount={pageCount}
                studentsCanDraw={studentsCanDraw}
                onToggleStudents={isTeacher ? () => post({ type: "permissions", canDraw: !studentsCanDraw }).catch(() => {}) : undefined}
                uploadImage={uploadImage}
                following={following}
                onFollow={isTeacher ? undefined : () => { setFollowing(true); setPageState(teacherPage); }}
              />
            ) : isTeacher ? (
              <div className="grid grid-cols-1 h-full auto-rows-fr gap-2 sm:grid-cols-2">
                <VideoTile big stream={localStream} avatar={myAvatar} name={`${me.name} (vos)`} muted mirrored={!sharing} micOn={micOn} camOn={camOn || sharing} />
                {others.map((p) => <VideoTile big key={p.userId} stream={remoteStreams[p.userId] ?? null} avatar={p.avatarUrl} name={p.name} micOn={p.micOn} camOn={p.camOn} />)}
              </div>
            ) : (
              <div className="relative h-full">
                <VideoTile big stream={mainStream} avatar={mainSpeaker?.avatarUrl} name={teacherName} micOn={mainSpeaker?.micOn} camOn={mainSpeaker ? mainSpeaker.camOn || !!mainStream?.getVideoTracks().length : false} badge="Profesor" />
                {(camOn || micOn) && (
                  <div className="absolute bottom-3 right-3 w-28 sm:w-40"><VideoTile stream={localStream} avatar={myAvatar} name="Vos" muted mirrored micOn={micOn} camOn={camOn} /></div>
                )}
              </div>
            )}
          </div>
        </main>

        {/* Panel lateral: chat / archivos / personas. En celular ocupa toda la pantalla. */}
        {side && (
          <aside className="fixed inset-0 z-40 flex flex-col bg-navy-900 lg:static lg:z-auto lg:w-80 lg:shrink-0 lg:border-l lg:border-white/5 xl:w-96">
            <div className="flex items-center border-b border-white/5 pt-[env(safe-area-inset-top)] text-sm">
              {sideTabs.map(([k, label, n]) => (
                <button key={k} onClick={() => setSide(k)} className={`relative flex flex-1 items-center justify-center gap-1.5 py-3 font-semibold ${side === k ? "border-b-2 border-brand-400 text-white" : "text-slate-400"}`}>
                  {label}
                  {n > 0 && <span className={`rounded-full px-1.5 text-[10px] ${k === "chat" ? "bg-rose-500 text-white" : "bg-white/10"}`}>{n}</span>}
                </button>
              ))}
              <button onClick={() => setSheetOpen(false)} aria-label="Cerrar panel" className="px-3 py-3 text-slate-400 hover:text-white lg:hidden"><X className="h-5 w-5" /></button>
            </div>
            {side === "chat" ? (
              <ChatPanel messages={chat} me={me} isTeacher={isTeacher} canSend={me.role !== "OBSERVER"} typing={typing} post={post} upload={upload} onError={setMediaError} active={side === "chat"} />
            ) : side === "files" ? (
              <FilesPanel messages={chat} />
            ) : (
              <div className="flex-1 space-y-1 overflow-y-auto p-3">
                {participants.map((p) => (
                  <div key={p.userId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/5">
                    <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-electric-500 text-xs font-bold">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.avatarUrl ? <img src={p.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" /> : initials(p.name)}
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-navy-900 ${p.online ? "bg-emerald-400" : "bg-slate-500"}`} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.name}{p.userId === me.id && " (vos)"}</p>
                      <p className="text-[11px] text-slate-400">{p.role === "TEACHER" ? "Profesor" : p.role === "OBSERVER" ? "Observador" : "Alumno"} · {p.online ? "en línea" : "desconectado"}{p.role === "STUDENT" && p.canDraw ? " · puede dibujar" : ""}</p>
                    </div>
                    {p.micOn ? <Mic className="h-4 w-4 text-slate-300" /> : <MicOff className="h-4 w-4 text-slate-500" />}
                    {p.camOn ? <Video className="h-4 w-4 text-slate-300" /> : <VideoOff className="h-4 w-4 text-slate-500" />}
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Controles */}
      <footer className="relative border-t border-white/5 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3">
        <div className="no-scrollbar mx-auto flex max-w-full items-center justify-start gap-1.5 overflow-x-auto sm:justify-center sm:gap-2">
          {me.role !== "OBSERVER" && (
            <>
              <Control on={micOn} onClick={toggleMic} label={micOn ? "Silenciar" : "Micrófono"} icon={micOn ? Mic : MicOff} danger={!micOn} />
              <Control on={camOn} onClick={toggleCam} label="Cámara" icon={camOn ? Video : VideoOff} danger={!camOn} />
              {canShareScreen && <Control on={sharing} onClick={toggleShare} label={sharing ? "Dejar de compartir" : "Pantalla"} icon={sharing ? MonitorX : MonitorUp} />}
            </>
          )}
          <Control on={view === "board"} onClick={() => setView(view === "board" ? "video" : "board")} label="Pizarra" icon={PenTool} />
          <Control on={side === "chat"} onClick={() => setSide(side === "chat" ? null : "chat")} label="Chat" icon={MessageSquare} badge={unread} />
          <Control on={side === "files"} onClick={() => setSide(side === "files" ? null : "files")} label="Archivos" icon={Paperclip} />
          <Control on={side === "people"} onClick={() => setSide(side === "people" ? null : "people")} label="Personas" icon={Users} />
          {me.role !== "OBSERVER" && (
            <Control on={showDevices} onClick={async () => { setShowDevices(!showDevices); if (navigator.mediaDevices) setDevices(await navigator.mediaDevices.enumerateDevices()); }} label="Dispositivos" icon={Settings2} />
          )}
          {isTeacher ? (
            <button onClick={endClass} className="ml-1 flex shrink-0 items-center gap-2 rounded-xl bg-rose-500 px-3 py-2.5 text-sm font-bold hover:bg-rose-600 sm:ml-3 sm:px-4"><PhoneOff className="h-4 w-4" /><span className="hidden sm:inline">Finalizar clase</span><span className="sm:hidden">Fin</span></button>
          ) : (
            <Link href={backHref} className="ml-1 flex shrink-0 items-center gap-2 rounded-xl bg-rose-500 px-3 py-2.5 text-sm font-bold hover:bg-rose-600 sm:ml-3 sm:px-4"><PhoneOff className="h-4 w-4" /> Salir</Link>
          )}
        </div>
        {showDevices && (
          <div className="absolute bottom-full left-1/2 z-50 mb-2 w-[min(20rem,calc(100vw-1rem))] -translate-x-1/2 rounded-2xl bg-white p-4 text-navy-900 shadow-2xl">
            <div className="flex items-center justify-between"><p className="text-sm font-bold">Dispositivos</p><button aria-label="Cerrar" onClick={() => setShowDevices(false)}><X className="h-4 w-4" /></button></div>
            {(["audioinput", "videoinput"] as const).map((k) => (
              <div key={k} className="mt-3">
                <label className="label">{k === "audioinput" ? "Micrófono" : "Cámara"}</label>
                <select className="input" onChange={(e) => startMedia(k === "audioinput" ? "audio" : "video", e.target.value)} defaultValue="">
                  <option value="" disabled>Elegir…</option>
                  {devices.filter((d) => d.kind === k).map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `${k === "audioinput" ? "Micrófono" : "Cámara"} ${i + 1}`}</option>)}
                </select>
              </div>
            ))}
            <p className="mt-3 text-[11px] text-slate-500">Si no ves nombres, activá primero el micrófono o la cámara para otorgar permisos.</p>
          </div>
        )}
      </footer>
    </div>
  );
}

const DESKTOP = "(min-width: 1024px)";
const noopSubscribe = () => () => {};
function subscribeDesktop(cb: () => void) {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function mergeChat(prev: ChatMsg[], incoming: ChatMsg[]) {
  const map = new Map(prev.map((m) => [m.id, m]));
  let changed = false;
  for (const m of incoming) {
    const old = map.get(m.id);
    if (!old || JSON.stringify(old) !== JSON.stringify(m)) { map.set(m.id, m); changed = true; }
  }
  return changed ? [...map.values()].sort((a, b) => a.id - b.id) : prev;
}

function Control({ on, onClick, label, icon: I, danger, badge }: { on: boolean; onClick: () => void; label: string; icon: typeof Mic; danger?: boolean; badge?: number }) {
  return (
    <button onClick={onClick} className="group relative flex shrink-0 flex-col items-center gap-1" aria-label={label} aria-pressed={on} title={label}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-full transition sm:h-11 sm:w-11 ${danger ? "bg-rose-500/90 hover:bg-rose-500" : on ? "bg-brand-600 hover:bg-brand-500" : "bg-white/10 hover:bg-white/20"}`}>
        <I className="h-5 w-5" />
      </span>
      {!!badge && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-5">{badge > 99 ? "99+" : badge}</span>}
      <span className="hidden text-[10px] text-slate-400 sm:block">{label}</span>
    </button>
  );
}
