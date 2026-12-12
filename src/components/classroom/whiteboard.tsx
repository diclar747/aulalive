"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MousePointer2, Pencil, Highlighter, Eraser, BrushCleaning, Minus, MoveUpRight, Square, Circle, Triangle, Type, ImagePlus, Trash2, Undo2, Redo2,
  ChevronLeft, ChevronRight, Plus, Lock, Download, Maximize2, Minimize2, Grid3x3, Bold, PaintBucket, X, Users,
} from "lucide-react";

/* ───────────────────────── Modelo ───────────────────────── */

export type Drawable =
  | { kind: "stroke"; uid: string; tool: "pen" | "highlighter" | "eraser"; color: string; width: number; points: number[] }
  | { kind: "shape"; uid: string; shape: "line" | "arrow" | "rect" | "ellipse" | "triangle"; color: string; width: number; fill?: boolean; x1: number; y1: number; x2: number; y2: number }
  | { kind: "text"; uid: string; color: string; size: number; x: number; y: number; text: string; font?: "sans" | "serif" | "mono"; bold?: boolean }
  | { kind: "image"; uid: string; src: string; x: number; y: number; w: number; h: number };

export type BoardOp =
  | { kind: "delete"; uid: string; targets: string[]; clear?: boolean }
  | { kind: "restore"; uid: string; targets: string[] }
  | { kind: "move"; uid: string; targets: string[]; dx: number; dy: number }
  | { kind: "clear"; uid: string } // versiones anteriores
  | { kind: "undo"; uid: string; target: string }; // versiones anteriores

export type BoardItem = Drawable | BoardOp;
export type BoardEvent = { id: number; page: number; userId: string; data: BoardItem };

type Tool = "select" | "pen" | "highlighter" | "eraser" | "pixel" | "line" | "arrow" | "rect" | "ellipse" | "triangle" | "text";
type ShapeTool = "line" | "arrow" | "rect" | "ellipse" | "triangle";
const isShapeTool = (t: Tool): t is ShapeTool => t === "line" || t === "arrow" || t === "rect" || t === "ellipse" || t === "triangle";
type Box = { x1: number; y1: number; x2: number; y2: number };
type Background = "dots" | "grid" | "lines" | "plain";

const COLORS = ["#141838", "#5b35f2", "#2f6bff", "#0ea5e9", "#e11d48", "#16a34a", "#f59e0b", "#ffffff"];
const WIDTHS = [2, 4, 7, 12];
const TEXT_SIZES: [number, string][] = [[22, "S"], [32, "M"], [46, "L"], [68, "XL"]];
const SYMBOLS = ["π", "√", "∑", "∫", "±", "≤", "≥", "≠", "≈", "∞", "α", "β", "θ", "λ", "Δ", "²", "³", "½", "→", "×", "÷", "°", "µ", "Ω"];
const RATIO = 16 / 9;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const isDrawable = (i: BoardItem): i is Drawable => i.kind === "stroke" || i.kind === "shape" || i.kind === "text" || i.kind === "image";

/** Escena visible de una página: aplica borrar/restaurar/mover en orden. */
function buildScene(events: BoardEvent[], page: number): Drawable[] {
  const items = new Map<string, Drawable>();
  const deleted = new Set<string>();
  const offset = new Map<string, [number, number]>();
  for (const e of events) {
    if (e.page !== page) continue;
    const d = e.data;
    switch (d.kind) {
      case "clear": for (const k of items.keys()) deleted.add(k); break;
      case "undo": deleted.add(d.target); break;
      case "delete": d.targets.forEach((t) => deleted.add(t)); break;
      case "restore": d.targets.forEach((t) => deleted.delete(t)); break;
      case "move": d.targets.forEach((t) => { const o = offset.get(t) ?? [0, 0]; offset.set(t, [o[0] + d.dx, o[1] + d.dy]); }); break;
      default: if (isDrawable(d)) items.set(d.uid, d);
    }
  }
  const out: Drawable[] = [];
  for (const it of items.values()) if (!deleted.has(it.uid)) out.push(shift(it, offset.get(it.uid)));
  return out;
}

function shift<T extends Drawable>(it: T, o?: [number, number]): T {
  if (!o || (o[0] === 0 && o[1] === 0)) return it;
  const [dx, dy] = o;
  if (it.kind === "stroke") return { ...it, points: it.points.map((v, i) => v + (i % 2 ? dy : dx)) };
  if (it.kind === "shape") return { ...it, x1: it.x1 + dx, x2: it.x2 + dx, y1: it.y1 + dy, y2: it.y2 + dy };
  return { ...it, x: (it as { x: number }).x + dx, y: (it as { y: number }).y + dy };
}

function invert(op: BoardItem): BoardItem {
  if (isDrawable(op)) return { kind: "delete", uid: uid(), targets: [op.uid] };
  if (op.kind === "delete") return { kind: "restore", uid: uid(), targets: op.targets };
  if (op.kind === "restore") return { kind: "delete", uid: uid(), targets: op.targets };
  if (op.kind === "move") return { kind: "move", uid: uid(), targets: op.targets, dx: -op.dx, dy: -op.dy };
  return op;
}

/* ───────────────────────── Dibujo ───────────────────────── */

let sansFamily = "Montserrat, system-ui, sans-serif";
function textFont(it: { size: number; font?: string; bold?: boolean }, scale: number) {
  const px = Math.max(6, Math.round(it.size * scale));
  const font = it.font ?? "serif";
  if (font === "serif") return `italic ${it.bold ? "700" : "400"} ${px}px Georgia, 'Times New Roman', serif`;
  if (font === "mono") return `${it.bold ? "700" : "400"} ${px}px ui-monospace, Consolas, monospace`;
  return `${it.bold ? "700" : "500"} ${px}px ${sansFamily}`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function textBox(it: Extract<Drawable, { kind: "text" }>): Box {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  const lines = it.text.split("\n");
  let w = 0;
  if (measureCtx) {
    measureCtx.font = textFont(it, 1);
    for (const l of lines) w = Math.max(w, measureCtx.measureText(l).width);
  }
  return { x1: it.x, y1: it.y, x2: it.x + w / 1000, y2: it.y + (lines.length * it.size * 1.25 * RATIO) / 1000 };
}

function bounds(it: Drawable): Box {
  if (it.kind === "stroke") {
    let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    for (let i = 0; i < it.points.length; i += 2) {
      x1 = Math.min(x1, it.points[i]); x2 = Math.max(x2, it.points[i]);
      y1 = Math.min(y1, it.points[i + 1]); y2 = Math.max(y2, it.points[i + 1]);
    }
    const p = it.width / 2000;
    return { x1: x1 - p, y1: y1 - p * RATIO, x2: x2 + p, y2: y2 + p * RATIO };
  }
  if (it.kind === "shape") return { x1: Math.min(it.x1, it.x2), y1: Math.min(it.y1, it.y2), x2: Math.max(it.x1, it.x2), y2: Math.max(it.y1, it.y2) };
  if (it.kind === "text") return textBox(it);
  return { x1: it.x, y1: it.y, x2: it.x + it.w, y2: it.y + it.h };
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** ¿El punto (en píxeles) toca el elemento? */
function hits(it: Drawable, px: number, py: number, W: number, H: number, tol = 8): boolean {
  if (it.kind === "stroke") {
    if (it.tool === "eraser") return false;
    const r = (it.width * W) / 2000 + tol;
    const p = it.points;
    if (p.length === 2) return Math.hypot(px - p[0] * W, py - p[1] * H) <= r;
    for (let i = 2; i < p.length; i += 2) if (distToSeg(px, py, p[i - 2] * W, p[i - 1] * H, p[i] * W, p[i + 1] * H) <= r) return true;
    return false;
  }
  if (it.kind === "shape") {
    const t = (it.width * W) / 2000 + tol;
    const x1 = it.x1 * W, y1 = it.y1 * H, x2 = it.x2 * W, y2 = it.y2 * H;
    if (it.shape === "line" || it.shape === "arrow") return distToSeg(px, py, x1, y1, x2, y2) <= t;
    const l = Math.min(x1, x2), r = Math.max(x1, x2), tp = Math.min(y1, y2), b = Math.max(y1, y2);
    const inside = px >= l - t && px <= r + t && py >= tp - t && py <= b + t;
    if (!inside) return false;
    if (it.fill) return true;
    if (it.shape === "ellipse") {
      const cx = (l + r) / 2, cy = (tp + b) / 2, rx = Math.max(1, (r - l) / 2), ry = Math.max(1, (b - tp) / 2);
      const d = Math.hypot((px - cx) / rx, (py - cy) / ry);
      return Math.abs(d - 1) * Math.min(rx, ry) <= t;
    }
    if (it.shape === "triangle") {
      const cx = (l + r) / 2;
      return distToSeg(px, py, cx, tp, r, b) <= t || distToSeg(px, py, r, b, l, b) <= t || distToSeg(px, py, l, b, cx, tp) <= t;
    }
    return !(px > l + t && px < r - t && py > tp + t && py < b - t);
  }
  const bx = bounds(it);
  return px >= bx.x1 * W - tol && px <= bx.x2 * W + tol && py >= bx.y1 * H - tol && py <= bx.y2 * H + tol;
}

const imageCache = new Map<string, HTMLImageElement>();

function drawItem(ctx: CanvasRenderingContext2D, it: Drawable, W: number, H: number, onImageLoad: () => void) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (it.kind === "stroke") {
    ctx.globalCompositeOperation = it.tool === "eraser" ? "destination-out" : "source-over";
    ctx.globalAlpha = it.tool === "highlighter" ? 0.35 : 1;
    ctx.strokeStyle = it.tool === "eraser" ? "#000" : it.color;
    ctx.lineWidth = it.width * (W / 1000);
    ctx.beginPath();
    for (let i = 0; i < it.points.length; i += 2) {
      const x = it.points[i] * W, y = it.points[i + 1] * H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    if (it.points.length === 2) ctx.lineTo(it.points[0] * W + 0.1, it.points[1] * H);
    ctx.stroke();
  } else if (it.kind === "shape") {
    ctx.strokeStyle = it.color;
    ctx.fillStyle = it.color;
    ctx.lineWidth = it.width * (W / 1000);
    const x1 = it.x1 * W, y1 = it.y1 * H, x2 = it.x2 * W, y2 = it.y2 * H;
    ctx.beginPath();
    if (it.shape === "rect") ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    else if (it.shape === "ellipse") ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    else if (it.shape === "triangle") {
      const l = Math.min(x1, x2), r = Math.max(x1, x2), t = Math.min(y1, y2), b = Math.max(y1, y2);
      ctx.moveTo((l + r) / 2, t); ctx.lineTo(r, b); ctx.lineTo(l, b); ctx.closePath();
    } else {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      if (it.shape === "arrow") {
        const a = Math.atan2(y2 - y1, x2 - x1), L = Math.max(10, ctx.lineWidth * 4);
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45));
      }
    }
    if (it.fill && it.shape !== "line" && it.shape !== "arrow") {
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.stroke();
  } else if (it.kind === "text") {
    ctx.fillStyle = it.color;
    ctx.font = textFont(it, W / 1000);
    ctx.textBaseline = "top";
    it.text.split("\n").forEach((line, i) => ctx.fillText(line, it.x * W, it.y * H + i * it.size * 1.25 * (W / 1000)));
  } else if (it.kind === "image") {
    let img = imageCache.get(it.src);
    if (!img) {
      img = new Image();
      img.onload = onImageLoad;
      img.src = it.src;
      imageCache.set(it.src, img);
    }
    if (img.complete && img.naturalWidth) ctx.drawImage(img, it.x * W, it.y * H, it.w * W, it.h * H);
  }
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, bg: Background, W: number, H: number) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  const step = W / 40;
  ctx.fillStyle = ctx.strokeStyle = "#e3e5f0";
  ctx.lineWidth = 1;
  if (bg === "dots") for (let x = step; x < W; x += step) for (let y = step; y < H; y += step) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
  if (bg === "grid" || bg === "lines") {
    ctx.beginPath();
    for (let y = step; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    if (bg === "grid") for (let x = step; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    ctx.stroke();
  }
}

/** Reduce imágenes grandes antes de subirlas (más rápido para todos). */
async function prepareImage(file: File): Promise<{ file: File; ratio: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const ratio = img.naturalWidth / img.naturalHeight;
    const max = 1920;
    if (file.size < 1.5 * 1048576 && Math.max(img.naturalWidth, img.naturalHeight) <= max) return { file, ratio };
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.85));
    return { file: new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }), ratio };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const isTypingTarget = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};

/* ───────────────────────── Componente ───────────────────────── */

type Editor = { x: number; y: number; value: string; replaces?: string; color: string; size: number; font: "sans" | "serif" | "mono"; bold: boolean };

export function Whiteboard({
  events, canDraw, isTeacher, myId, onEmit, page, setPage, pageCount, onToggleStudents, studentsCanDraw, uploadImage, following, onFollow,
}: {
  events: BoardEvent[];
  canDraw: boolean;
  isTeacher: boolean;
  myId: string;
  onEmit: (page: number, item: BoardItem) => void;
  page: number;
  setPage: (p: number) => void;
  pageCount: number;
  onToggleStudents?: () => void;
  studentsCanDraw?: boolean;
  uploadImage: (file: File) => Promise<string>;
  following?: boolean;
  onFollow?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draftRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState({ w: 800, h: 450 });
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(4);
  const [fill, setFill] = useState(false);
  const [textSize, setTextSize] = useState(32);
  const [font, setFont] = useState<"sans" | "serif" | "mono">("sans");
  const [bold, setBold] = useState(false);
  const [bg, setBg] = useState<Background>("dots");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [erasing, setErasing] = useState<string[]>([]);
  const [showStyle, setShowStyle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [, force] = useState(0);
  const undoStack = useRef<BoardItem[][]>([]);
  const redoStack = useRef<BoardItem[][]>([]);
  const [hist, setHist] = useState({ u: 0, r: 0 });
  const syncHist = () => setHist({ u: undoStack.current.length, r: redoStack.current.length });
  const gesture = useRef<{ start: [number, number]; points: number[]; mode: "draw" | "move" | "marquee" | "erase" } | null>(null);
  const lastPoint = useRef<[number, number]>([0.06, 0.08]);

  useEffect(() => {
    sansFamily = getComputedStyle(document.body).fontFamily || sansFamily;
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      let w = r.width, h = w / RATIO;
      if (h > r.height) { h = r.height; w = h * RATIO; }
      setSize({ w: Math.max(100, Math.floor(w)), h: Math.max(56, Math.floor(h)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const scene = useMemo(() => buildScene(events, page), [events, page]);
  const sceneIds = useMemo(() => new Set(scene.map((s) => s.uid)), [scene]);
  const liveSelected = useMemo(() => selected.filter((s) => sceneIds.has(s)), [selected, sceneIds]);
  const ownerOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of events) if (isDrawable(e.data)) m.set(e.data.uid, e.userId);
    return m;
  }, [events]);
  const canTouch = useCallback((id: string) => isTeacher || ownerOf.get(id) === myId, [isTeacher, ownerOf, myId]);

  /** Escena tal como se ve ahora (con arrastre y borrado en curso, sin el texto que se está editando). */
  const shown = useMemo(() => {
    const hidden = new Set([...erasing, ...(editor?.replaces ? [editor.replaces] : [])]);
    const sel = new Set(liveSelected);
    return scene.filter((s) => !hidden.has(s.uid)).map((s) => (drag && sel.has(s.uid) ? shift(s, [drag.dx, drag.dy]) : s));
  }, [scene, erasing, editor, liveSelected, drag]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size.w * dpr;
    c.height = size.h * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    for (const it of shown) drawItem(ctx, it, size.w, size.h, () => force((n) => n + 1));
  });

  /* ───── Historial (deshacer / rehacer de mis acciones) ───── */
  const commit = useCallback((ops: BoardItem[]) => {
    if (!ops.length) return;
    ops.forEach((op) => onEmit(page, op));
    undoStack.current.push(ops);
    if (undoStack.current.length > 200) undoStack.current.shift();
    redoStack.current = [];
    syncHist();
  }, [onEmit, page]);

  const undo = useCallback(() => {
    const ops = undoStack.current.pop();
    if (!ops) return;
    const inv = [...ops].reverse().map(invert);
    inv.forEach((op) => onEmit(page, op));
    redoStack.current.push(inv);
    setSelected([]);
    syncHist();
  }, [onEmit, page]);

  const redo = useCallback(() => {
    const ops = redoStack.current.pop();
    if (!ops) return;
    const inv = [...ops].reverse().map(invert);
    inv.forEach((op) => onEmit(page, op));
    undoStack.current.push(inv);
    syncHist();
  }, [onEmit, page]);

  // El historial es por página
  useEffect(() => {
    undoStack.current = [];
    redoStack.current = [];
    return () => setHist({ u: 0, r: 0 });
  }, [page]);

  const deleteSelected = useCallback(() => {
    const targets = liveSelected.filter(canTouch);
    if (targets.length) commit([{ kind: "delete", uid: uid(), targets }]);
    setSelected([]);
  }, [liveSelected, canTouch, commit]);

  const clearAll = () => {
    if (!scene.length) return;
    if (!confirm("¿Borrar todo el contenido de esta página para todos? Podés deshacerlo con Ctrl+Z.")) return;
    commit([{ kind: "delete", uid: uid(), targets: scene.map((s) => s.uid), clear: true }]);
    setSelected([]);
  };

  /* ───── Texto con el teclado ───── */
  const openEditor = useCallback((x: number, y: number, initial = "", existing?: Extract<Drawable, { kind: "text" }>) => {
    setSelected([]);
    setEditor(existing
      ? { x: existing.x, y: existing.y, value: existing.text, replaces: existing.uid, color: existing.color, size: existing.size, font: existing.font ?? "serif", bold: !!existing.bold }
      : { x, y, value: initial, color, size: textSize, font, bold });
  }, [color, textSize, font, bold]);

  const commitEditor = useCallback(() => {
    const ed = editor;
    if (!ed) return;
    setEditor(null);
    {
      const text = ed.value.replace(/\s+$/, "");
      const ops: BoardItem[] = [];
      const original = ed.replaces ? scene.find((s) => s.uid === ed.replaces) : undefined;
      const unchanged = original?.kind === "text" && original.text === text && original.color === ed.color && original.size === ed.size && (original.font ?? "serif") === ed.font && !!original.bold === ed.bold;
      if (!unchanged) {
        if (ed.replaces) ops.push({ kind: "delete", uid: uid(), targets: [ed.replaces] });
        if (text.trim()) ops.push({ kind: "text", uid: uid(), color: ed.color, size: ed.size, x: ed.x, y: ed.y, text, font: ed.font, bold: ed.bold });
      }
      if (ops.length) commit(ops);
    }
  }, [editor, scene, commit]);

  // Mantener sincronizado el estilo del editor con la barra
  const styleEditor = (patch: Partial<Editor>) => setEditor((ed) => (ed ? { ...ed, ...patch } : ed));

  const editorKey = editor ? `${editor.x},${editor.y},${editor.replaces ?? ""}` : null;
  useEffect(() => {
    if (!editorKey) return;
    const id = setTimeout(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 0);
    return () => clearTimeout(id);
  }, [editorKey]);

  /* ───── Atajos de teclado ───── */
  useEffect(() => {
    if (!canDraw) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || editor) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === "a" && tool === "select") { e.preventDefault(); setSelected(scene.filter((s) => canTouch(s.uid)).map((s) => s.uid)); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && liveSelected.length) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === "Escape") { setSelected([]); return; }
      if (mod || e.altKey) return;
      // Con la herramienta Texto activa, empezar a escribir directamente
      if (tool === "text" && e.key.length === 1) { e.preventDefault(); openEditor(lastPoint.current[0], lastPoint.current[1], e.key); return; }
      const map: Record<string, Tool> = { v: "select", p: "pen", m: "highlighter", b: "eraser", g: "pixel", l: "line", a: "arrow", r: "rect", o: "ellipse", t: "text" };
      const t = map[e.key.toLowerCase()];
      if (t) { setTool(t); setSelected([]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canDraw, editor, tool, scene, liveSelected, undo, redo, deleteSelected, openEditor, canTouch]);

  /* ───── Imágenes (botón, pegar, arrastrar) ───── */
  const insertImage = useCallback(async (f: File | undefined | null) => {
    if (!f || !canDraw) return;
    if (!f.type.startsWith("image/")) { alert("En la pizarra se pueden insertar imágenes (JPG, PNG, GIF, WebP). Los demás archivos se envían por el chat."); return; }
    setBusy(true);
    try {
      const { file, ratio } = await prepareImage(f);
      const src = await uploadImage(file);
      let w = 0.45, h = (w * RATIO) / ratio;
      if (h > 0.8) { h = 0.8; w = (h * ratio) / RATIO; }
      commit([{ kind: "image", uid: uid(), src, x: (1 - w) / 2, y: (1 - h) / 2, w, h }]);
      setTool("select");
    } catch (e) {
      alert((e as Error).message || "No se pudo subir la imagen");
    } finally {
      setBusy(false);
    }
  }, [canDraw, uploadImage, commit]);

  useEffect(() => {
    if (!canDraw) return;
    const onPaste = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); insertImage(f); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [canDraw, insertImage]);

  /* ───── Puntero ───── */
  const pos = (e: React.PointerEvent | React.MouseEvent) => {
    const r = draftRef.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as [number, number];
  };
  const topHit = (p: [number, number], only?: (d: Drawable) => boolean) => {
    for (let i = shown.length - 1; i >= 0; i--) {
      const it = shown[i];
      if ((!only || only(it)) && hits(it, p[0] * size.w, p[1] * size.h, size.w, size.h)) return it;
    }
    return null;
  };

  const strokeWidth = (t: Tool) => (t === "highlighter" ? width * 4 : t === "pixel" ? width * 5 : width);

  const drawDraft = (end: [number, number]) => {
    const c = draftRef.current!;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== size.w * dpr || c.height !== size.h * dpr) { c.width = size.w * dpr; c.height = size.h * dpr; }
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const g = gesture.current;
    if (!g) return;
    if (tool === "pixel" || tool === "eraser") {
      ctx.fillStyle = "rgba(20,24,56,.10)";
      ctx.strokeStyle = "rgba(20,24,56,.35)";
      ctx.beginPath();
      ctx.arc(end[0] * size.w, end[1] * size.h, tool === "pixel" ? (strokeWidth("pixel") * size.w) / 2000 : 9, 0, 7);
      ctx.fill();
      ctx.stroke();
      return;
    }
    if (tool === "pen" || tool === "highlighter") {
      drawItem(ctx, { kind: "stroke", uid: "draft", tool, color, width: strokeWidth(tool), points: g.points }, size.w, size.h, () => {});
    } else if (isShapeTool(tool)) {
      drawItem(ctx, { kind: "shape", uid: "draft", shape: tool, color, width, fill, x1: g.start[0], y1: g.start[1], x2: end[0], y2: end[1] }, size.w, size.h, () => {});
    }
  };
  const clearDraft = () => {
    const c = draftRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  };

  const onDown = (e: React.PointerEvent) => {
    if (!canDraw || e.button > 0) return;
    if (editor) { e.preventDefault(); commitEditor(); return; }
    setShowStyle(false);
    const p = pos(e);
    lastPoint.current = p;
    if (tool === "text") {
      // Evita que el clic le quite el foco al cuadro de texto recién creado
      e.preventDefault();
      const t = topHit(p, (d) => d.kind === "text" && canTouch(d.uid));
      openEditor(p[0], p[1], "", t?.kind === "text" ? t : undefined);
      return;
    }
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    if (tool === "select") {
      const hit = topHit(p, (d) => canTouch(d.uid));
      if (hit) {
        if (!liveSelected.includes(hit.uid)) setSelected(e.shiftKey ? [...liveSelected, hit.uid] : [hit.uid]);
        gesture.current = { start: p, points: [], mode: "move" };
        setDrag({ dx: 0, dy: 0 });
      } else {
        if (!e.shiftKey) setSelected([]);
        gesture.current = { start: p, points: [], mode: "marquee" };
        setMarquee({ x1: p[0], y1: p[1], x2: p[0], y2: p[1] });
      }
      return;
    }
    if (tool === "eraser") {
      gesture.current = { start: p, points: [], mode: "erase" };
      const hit = topHit(p, (d) => canTouch(d.uid));
      if (hit) setErasing([hit.uid]);
      drawDraft(p);
      return;
    }
    gesture.current = { start: p, points: [p[0], p[1]], mode: "draw" };
    drawDraft(p);
  };

  const onMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = pos(e);
    if (g.mode === "move") { setDrag({ dx: p[0] - g.start[0], dy: p[1] - g.start[1] }); return; }
    if (g.mode === "marquee") { setMarquee({ x1: g.start[0], y1: g.start[1], x2: p[0], y2: p[1] }); return; }
    if (g.mode === "erase") {
      const hit = topHit(p, (d) => canTouch(d.uid) && !erasing.includes(d.uid));
      if (hit) setErasing((x) => [...x, hit.uid]);
      drawDraft(p);
      return;
    }
    if (tool === "pen" || tool === "highlighter" || tool === "pixel") g.points.push(+p[0].toFixed(4), +p[1].toFixed(4));
    drawDraft(p);
  };

  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    const p = pos(e);
    clearDraft();
    if (g.mode === "move") {
      const d = { dx: p[0] - g.start[0], dy: p[1] - g.start[1] };
      setDrag(null);
      const targets = selected.filter((s) => sceneIds.has(s));
      if (targets.length && Math.hypot(d.dx, d.dy) > 0.002) commit([{ kind: "move", uid: uid(), targets, ...d }]);
      return;
    }
    if (g.mode === "marquee") {
      const m = { x1: Math.min(g.start[0], p[0]), y1: Math.min(g.start[1], p[1]), x2: Math.max(g.start[0], p[0]), y2: Math.max(g.start[1], p[1]) };
      setMarquee(null);
      if (m.x2 - m.x1 > 0.005 || m.y2 - m.y1 > 0.005) {
        const inside = scene.filter((s) => {
          if (!canTouch(s.uid) || (s.kind === "stroke" && s.tool === "eraser")) return false;
          const b = bounds(s);
          return b.x1 < m.x2 && b.x2 > m.x1 && b.y1 < m.y2 && b.y2 > m.y1;
        });
        setSelected((cur) => [...new Set([...(e.shiftKey ? cur : []), ...inside.map((s) => s.uid)])]);
      }
      return;
    }
    if (g.mode === "erase") {
      const targets = [...new Set(erasing)];
      setErasing([]);
      if (targets.length) commit([{ kind: "delete", uid: uid(), targets }]);
      return;
    }
    if (tool === "pen" || tool === "highlighter" || tool === "pixel") {
      commit([{ kind: "stroke", uid: uid(), tool: tool === "pixel" ? "eraser" : tool, color, width: strokeWidth(tool), points: g.points }]);
    } else if (isShapeTool(tool) && Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) > 0.005) {
      commit([{ kind: "shape", uid: uid(), shape: tool, color, width, fill, x1: g.start[0], y1: g.start[1], x2: p[0], y2: p[1] }]);
    }
  };

  const onDouble = (e: React.MouseEvent) => {
    if (!canDraw || tool !== "select") return;
    const p = pos(e);
    const t = topHit(p, (d) => d.kind === "text" && canTouch(d.uid));
    if (t?.kind === "text") openEditor(t.x, t.y, "", t);
  };

  /* ───── Exportar / pantalla completa ───── */
  const exportPng = () => {
    const W = 1920, H = 1080;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d")!;
    drawBackground(ctx, bg, W, H);
    // borrador de trazo: dibujar en capa aparte para no "perforar" el fondo
    const layer = document.createElement("canvas");
    layer.width = W; layer.height = H;
    const lctx = layer.getContext("2d")!;
    for (const it of scene) drawItem(lctx, it, W, H, () => {});
    ctx.drawImage(layer, 0, 0);
    const a = document.createElement("a");
    a.download = `pizarra-pagina-${page + 1}.png`;
    a.href = c.toDataURL("image/png");
    a.click();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  /* ───── Recuadros de selección ───── */
  const selBoxes = shown.filter((s) => liveSelected.includes(s.uid)).map((s) => ({ id: s.uid, b: bounds(s) }));

  const tools: [Tool, typeof Pencil, string, string][] = [
    ["select", MousePointer2, "Seleccionar y mover", "V"],
    ["pen", Pencil, "Lápiz", "P"],
    ["highlighter", Highlighter, "Resaltador", "M"],
    ["text", Type, "Texto con el teclado", "T"],
    ["eraser", Eraser, "Borrar objeto (tocá o pasá por encima)", "B"],
    ["pixel", BrushCleaning, "Goma de trazo", "G"],
    ["line", Minus, "Línea", "L"],
    ["arrow", MoveUpRight, "Flecha", "A"],
    ["rect", Square, "Rectángulo", "R"],
    ["ellipse", Circle, "Círculo", "O"],
    ["triangle", Triangle, "Triángulo", ""],
  ];

  const btn = "shrink-0 rounded-lg p-2 transition disabled:opacity-35 text-navy-900 hover:bg-slate-100";
  const editorFontPx = editor ? editor.size * (size.w / 1000) : 16;
  const editorFont = editor ? textFont(editor, size.w / 1000) : "";
  const cursor = !canDraw ? "cursor-default" : tool === "text" ? "cursor-text" : tool === "select" ? "cursor-default" : tool === "eraser" ? "cursor-pointer" : "cursor-crosshair";
  const showTextStyle = tool === "text" || !!editor;

  return (
    <div ref={rootRef} className={`flex h-full flex-col gap-2 ${fullscreen ? "bg-navy-950 p-3" : ""}`}>
      {/* Barra de herramientas */}
      <div className="relative flex items-center gap-1 rounded-xl bg-white/95 px-1.5 py-1 shadow-sm">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto lg:flex-wrap lg:overflow-visible">
          {canDraw ? (
            <>
              {tools.map(([t, I, label, key]) => (
                <button key={t} title={key ? `${label} (${key})` : label} aria-label={label} aria-pressed={tool === t}
                  onClick={() => { if (editor) commitEditor(); setTool(t); setSelected([]); }}
                  className={`shrink-0 rounded-lg p-2 transition ${tool === t ? "bg-brand-600 text-white" : "text-navy-900 hover:bg-slate-100"}`}>
                  <I className="h-4 w-4" />
                </button>
              ))}
              <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />
              <button title="Color y grosor" aria-label="Color y grosor" onClick={() => setShowStyle((s) => !s)} className="flex shrink-0 items-center gap-1 rounded-lg p-1.5 hover:bg-slate-100">
                <span className="h-5 w-5 rounded-full border border-slate-300" style={{ background: editor?.color ?? color }} />
                <span className="rounded-full bg-navy-900" style={{ width: 4 + width * 1.2, height: 4 + width * 1.2 }} />
              </button>
              <div className="hidden shrink-0 items-center gap-1 lg:flex">
                {COLORS.slice(0, 6).map((c) => (
                  <button key={c} aria-label={`Color ${c}`} onClick={() => { setColor(c); styleEditor({ color: c }); }}
                    className={`h-5 w-5 rounded-full border-2 ${color === c ? "border-brand-500 ring-2 ring-brand-200" : "border-white"}`} style={{ background: c }} />
                ))}
              </div>
              {showTextStyle && (
                <>
                  <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />
                  <select aria-label="Tipo de letra" value={editor?.font ?? font} onChange={(e) => { const v = e.target.value as Editor["font"]; setFont(v); styleEditor({ font: v }); }}
                    onMouseDown={(e) => e.stopPropagation()} className="shrink-0 rounded-lg border border-slate-200 px-1.5 py-1 text-xs text-navy-900">
                    <option value="sans">Normal</option><option value="serif">Fórmula</option><option value="mono">Código</option>
                  </select>
                  <select aria-label="Tamaño de letra" value={editor?.size ?? textSize} onChange={(e) => { const v = Number(e.target.value); setTextSize(v); styleEditor({ size: v }); }}
                    className="shrink-0 rounded-lg border border-slate-200 px-1.5 py-1 text-xs text-navy-900">
                    {TEXT_SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <button title="Negrita" aria-label="Negrita" aria-pressed={editor?.bold ?? bold} onMouseDown={(e) => e.preventDefault()} onClick={() => { const v = !(editor?.bold ?? bold); setBold(v); styleEditor({ bold: v }); }}
                    className={`shrink-0 rounded-lg p-2 ${(editor?.bold ?? bold) ? "bg-brand-100 text-brand-700" : "text-navy-900 hover:bg-slate-100"}`}><Bold className="h-4 w-4" /></button>
                </>
              )}
              <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />
              <button title="Insertar imagen (también podés pegar o arrastrar)" aria-label="Insertar imagen" disabled={busy} onClick={() => fileRef.current?.click()} className={btn}>
                {busy ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" /> : <ImagePlus className="h-4 w-4" />}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { insertImage(e.target.files?.[0]); e.target.value = ""; }} />
              <button title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled={!hist.u} onClick={undo} className={btn}><Undo2 className="h-4 w-4" /></button>
              <button title="Rehacer (Ctrl+Y)" aria-label="Rehacer" disabled={!hist.r} onClick={redo} className={btn}><Redo2 className="h-4 w-4" /></button>
              <button title="Eliminar selección (Supr)" aria-label="Eliminar selección" disabled={!liveSelected.length} onClick={deleteSelected} className={btn}><X className="h-4 w-4" /></button>
              {isTeacher && (
                <button title="Limpiar toda la página" aria-label="Limpiar toda la página" disabled={!scene.length} onClick={clearAll} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-35">
                  <Trash2 className="h-4 w-4" /> <span className="hidden xl:inline">Limpiar todo</span>
                </button>
              )}
            </>
          ) : (
            <span className="flex shrink-0 items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-slate-500"><Lock className="h-3.5 w-3.5" /> Solo lectura: el profesor controla la pizarra</span>
          )}
          <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />
          <button title="Fondo" aria-label="Cambiar fondo" onClick={() => setBg((b) => (b === "dots" ? "grid" : b === "grid" ? "lines" : b === "lines" ? "plain" : "dots"))} className={btn}><Grid3x3 className="h-4 w-4" /></button>
          <button title="Descargar página como imagen" aria-label="Descargar página" onClick={exportPng} className={btn}><Download className="h-4 w-4" /></button>
          <button title={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"} aria-label="Pantalla completa" onClick={toggleFullscreen} className={`${btn} hidden sm:block`}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 border-l border-slate-200 pl-1 text-xs font-semibold text-navy-900">
          {isTeacher && onToggleStudents && (
            <button onClick={onToggleStudents} title={studentsCanDraw ? "Los alumnos pueden dibujar" : "Los alumnos solo ven"}
              className={`mr-1 flex items-center gap-1 rounded-lg px-2 py-1.5 ${studentsCanDraw ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
              <Users className="h-3.5 w-3.5" /> <span className="hidden md:inline">{studentsCanDraw ? "Alumnos dibujan" : "Alumnos ven"}</span>
            </button>
          )}
          {!isTeacher && onFollow && !following && (
            <button onClick={onFollow} className="mr-1 rounded-lg bg-brand-50 px-2 py-1.5 text-brand-700">Seguir al profesor</button>
          )}
          <button aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(Math.max(0, page - 1))} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <span className="tabular-nums">{page + 1}/{pageCount}</span>
          <button aria-label="Página siguiente" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)} className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
          {isTeacher && <button aria-label="Nueva página" title="Nueva página" onClick={() => setPage(pageCount)} className="rounded-lg p-1.5 hover:bg-slate-100"><Plus className="h-4 w-4" /></button>}
        </div>

        {showStyle && canDraw && (
          <div className="absolute left-2 top-full z-30 mt-2 w-64 rounded-2xl bg-white p-3 text-navy-900 shadow-2xl ring-1 ring-slate-200">
            <p className="text-xs font-semibold text-slate-500">Color</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button key={c} aria-label={`Color ${c}`} onClick={() => { setColor(c); styleEditor({ color: c }); }}
                  className={`h-7 w-7 rounded-full border ${color === c ? "ring-2 ring-brand-500 ring-offset-2" : "border-slate-300"}`} style={{ background: c }} />
              ))}
              <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-slate-300 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Otro color">
                <input type="color" value={color} onChange={(e) => { setColor(e.target.value); styleEditor({ color: e.target.value }); }} className="absolute inset-0 cursor-pointer opacity-0" />
              </label>
            </div>
            <p className="mt-3 text-xs font-semibold text-slate-500">Grosor</p>
            <div className="mt-2 flex gap-2">
              {WIDTHS.map((w) => (
                <button key={w} aria-label={`Grosor ${w}`} onClick={() => setWidth(w)} className={`flex h-9 w-9 items-center justify-center rounded-lg ${width === w ? "bg-brand-100" : "hover:bg-slate-100"}`}>
                  <span className="rounded-full bg-navy-900" style={{ width: 3 + w * 1.3, height: 3 + w * 1.3 }} />
                </button>
              ))}
            </div>
            <button onClick={() => setFill((f) => !f)} className={`mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm ${fill ? "bg-brand-50 text-brand-700" : "hover:bg-slate-50"}`}>
              <PaintBucket className="h-4 w-4" /> Figuras con relleno: {fill ? "sí" : "no"}
            </button>
          </div>
        )}
      </div>

      {/* Lienzo */}
      <div ref={wrapRef} className="relative flex min-h-0 flex-1 items-start justify-center sm:items-center"
        onDragOver={(e) => { if (canDraw && e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
        onDrop={(e) => { if (!canDraw) return; e.preventDefault(); insertImage(e.dataTransfer.files[0]); }}>
        <div className="relative overflow-hidden rounded-2xl bg-white shadow-inner" style={{
          width: size.w, height: size.h,
          backgroundImage: bg === "dots" ? "radial-gradient(#dfe1ee 1px, transparent 1px)" : bg === "grid" ? "linear-gradient(#e3e5f0 1px, transparent 1px), linear-gradient(90deg, #e3e5f0 1px, transparent 1px)" : bg === "lines" ? "linear-gradient(#e3e5f0 1px, transparent 1px)" : "none",
          backgroundSize: `${size.w / 40}px ${size.w / 40}px`,
        }}>
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
          <canvas
            ref={draftRef}
            className={`absolute inset-0 h-full w-full touch-none select-none ${cursor}`}
            onPointerDown={onDown}
            onPointerMove={(e) => { if (canDraw) lastPoint.current = pos(e); onMove(e); }}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onDoubleClick={onDouble}
          />
          {selBoxes.map(({ id, b }) => (
            <div key={id} className="pointer-events-none absolute rounded-sm border-2 border-dashed border-brand-500"
              style={{ left: b.x1 * size.w - 4, top: b.y1 * size.h - 4, width: (b.x2 - b.x1) * size.w + 8, height: (b.y2 - b.y1) * size.h + 8 }} />
          ))}
          {marquee && (
            <div className="pointer-events-none absolute border border-brand-500 bg-brand-500/10"
              style={{ left: Math.min(marquee.x1, marquee.x2) * size.w, top: Math.min(marquee.y1, marquee.y2) * size.h, width: Math.abs(marquee.x2 - marquee.x1) * size.w, height: Math.abs(marquee.y2 - marquee.y1) * size.h }} />
          )}
          {editor && (
            <div className="absolute z-20" style={{ left: editor.x * size.w, top: editor.y * size.h }}>
              <textarea
                ref={editorRef}
                autoFocus
                onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                value={editor.value}
                aria-label="Texto en la pizarra"
                spellCheck={false}
                onChange={(e) => setEditor({ ...editor, value: e.target.value })}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") { e.preventDefault(); setEditor(null); }
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEditor(); }
                }}
                onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node)) commitEditor(); }}
                rows={Math.max(1, editor.value.split("\n").length)}
                placeholder="Escribí…"
                className="block resize-none overflow-hidden whitespace-pre rounded-md border-2 border-dashed border-brand-400 bg-white/60 p-0 leading-[1.25] outline-none placeholder:text-slate-300"
                style={{
                  font: editorFont, color: editor.color,
                  width: Math.min(size.w - editor.x * size.w - 4, Math.max(editorFontPx * 4, (measureLines(editor.value, editorFont) + editorFontPx))),
                  lineHeight: `${editorFontPx * 1.25}px`,
                }}
              />
              <div className="mt-1 flex max-w-[22rem] flex-wrap items-center gap-1 rounded-lg bg-white p-1 shadow-lg ring-1 ring-slate-200">
                {SYMBOLS.map((s) => (
                  <button key={s} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => setEditor({ ...editor, value: editor.value + s })}
                    className="h-6 min-w-6 rounded bg-slate-100 px-1 font-serif text-sm text-navy-900 hover:bg-brand-100">{s}</button>
                ))}
                <span className="ml-auto flex gap-1">
                  <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => setEditor(null)} className="rounded px-2 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100">Esc</button>
                  <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={commitEditor} className="rounded bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">Listo</button>
                </span>
              </div>
            </div>
          )}
          {canDraw && tool === "text" && !editor && (
            <span className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-navy-900/75 px-2 py-1 text-[11px] text-white">Hacé clic donde quieras escribir, o empezá a tipear · Enter: nueva línea · Ctrl+Enter: listo</span>
          )}
        </div>
      </div>
    </div>
  );
}

function measureLines(text: string, font: string) {
  measureCtx ??= typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  if (!measureCtx) return 0;
  measureCtx.font = font;
  return Math.max(0, ...text.split("\n").map((l) => measureCtx!.measureText(l).width));
}
