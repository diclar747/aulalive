import type { Prisma } from "@prisma/client";
import { getUser } from "@/lib/auth";
import { classroomAccess } from "@/lib/classroom";
import { db } from "@/lib/db";
import { notify } from "@/lib/audit";

const ONLINE_MS = 8000;
const TYPING_MS = 4000;
/** Margen de solapamiento para no perder mensajes editados casi al mismo tiempo que la consulta anterior. */
const CHAT_OVERLAP_MS = 5000;

const chatInclude = {
  user: { select: { name: true } },
  file: { select: { id: true, name: true, mime: true, size: true, kind: true, durationMs: true } },
  replyTo: { select: { id: true, body: true, deletedAt: true, user: { select: { name: true } }, file: { select: { kind: true, name: true } } } },
  reactions: { select: { emoji: true, userId: true } },
} satisfies Prisma.ChatMessageInclude;

type ChatRow = Prisma.ChatMessageGetPayload<{ include: typeof chatInclude }>;

function serializeChat(m: ChatRow) {
  const deleted = !!m.deletedAt;
  const reactions: Record<string, string[]> = {};
  for (const r of m.reactions) (reactions[r.emoji] ??= []).push(r.userId);
  return {
    id: m.id,
    kind: m.kind,
    body: deleted ? "" : m.body,
    name: m.user?.name ?? "Sistema",
    userId: m.userId,
    at: m.createdAt,
    deleted,
    file: deleted || !m.file ? null : { ...m.file, url: `/api/v1/files/${m.file.id}` },
    replyTo: m.replyTo
      ? { id: m.replyTo.id, name: m.replyTo.user?.name ?? "", body: m.replyTo.deletedAt ? "Mensaje eliminado" : m.replyTo.body.slice(0, 140), fileKind: m.replyTo.deletedAt ? null : m.replyTo.file?.kind ?? null, fileName: m.replyTo.file?.name ?? null }
      : null,
    reactions: Object.entries(reactions).map(([emoji, users]) => ({ emoji, users })),
  };
}

/** Sincronización del aula (polling). En producción: LiveKit + WebSockets. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/classrooms/[id]/sync">) {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const access = await classroomAccess(id, user);
  if (!access.ok) {
    const b = await db.booking.findUnique({ where: { id }, select: { status: true } });
    return Response.json({ error: access.reason, status: b?.status ?? null }, { status: 403 });
  }
  const url = new URL(req.url);
  const chatSince = Number(url.searchParams.get("chatSince") ?? 0);
  const boardAfter = Number(url.searchParams.get("board") ?? 0);
  const signalAfter = Number(url.searchParams.get("signal") ?? -1);
  const now = new Date();

  // Presencia + aviso de ingreso
  const existing = await db.classroomParticipant.findUnique({ where: { bookingId_userId: { bookingId: id, userId: user.id } } });
  if (!existing) {
    await db.classroomParticipant.create({
      data: { bookingId: id, userId: user.id, role: access.role, canDraw: access.role === "TEACHER" },
    });
    await db.chatMessage.create({ data: { bookingId: id, kind: "SYSTEM", body: `${user.name} se unió a la clase` } });
  } else {
    if (now.getTime() - existing.lastSeenAt.getTime() > ONLINE_MS * 2) {
      await db.chatMessage.create({ data: { bookingId: id, kind: "SYSTEM", body: `${user.name} volvió a conectarse` } });
    }
    await db.classroomParticipant.update({ where: { bookingId_userId: { bookingId: id, userId: user.id } }, data: { lastSeenAt: now } });
  }
  if (access.role === "TEACHER" && access.booking.status === "CONFIRMED") {
    const started = await db.booking.updateMany({ where: { id, status: "CONFIRMED" }, data: { status: "IN_PROGRESS", startedAt: now } });
    if (started.count > 0) {
      await db.bookingStatusHistory.create({ data: { bookingId: id, fromStatus: "CONFIRMED", toStatus: "IN_PROGRESS", actorId: user.id, reason: "El profesor inició la clase" } });
      // Aviso push a los alumnos: el profesor ya está en el aula
      const attendees = await db.bookingAttendee.findMany({ where: { bookingId: id, status: "PAID" }, select: { studentId: true } });
      for (const a of attendees) {
        await notify(a.studentId, "¡Tu clase empezó! 🔴", `${user.name} ya está en el aula: ${access.booking.title}.`, `/aula/${id}`, undefined, { urgent: true, tag: `started-${id}` });
      }
    }
  }

  const maxSignal = signalAfter < 0 ? await db.rtcSignal.aggregate({ where: { bookingId: id }, _max: { id: true } }) : null;
  const chatQuery =
    chatSince > 0
      ? db.chatMessage.findMany({ where: { bookingId: id, updatedAt: { gte: new Date(chatSince - CHAT_OVERLAP_MS) } }, include: chatInclude, orderBy: { updatedAt: "asc" }, take: 500 })
      : db.chatMessage.findMany({ where: { bookingId: id }, include: chatInclude, orderBy: { id: "desc" }, take: 300 }).then((r) => r.reverse());
  const [chat, board, signals, participants] = await Promise.all([
    chatQuery,
    db.whiteboardEvent.findMany({ where: { bookingId: id, id: { gt: boardAfter } }, orderBy: { id: "asc" }, take: 500 }),
    signalAfter < 0
      ? Promise.resolve([])
      : db.rtcSignal.findMany({ where: { bookingId: id, toUserId: user.id, id: { gt: signalAfter } }, orderBy: { id: "asc" }, take: 200 }),
    db.classroomParticipant.findMany({ where: { bookingId: id } }),
  ]);
  const names = await db.user.findMany({ where: { id: { in: participants.map((p) => p.userId) } }, select: { id: true, name: true, avatarUrl: true } });
  const current = await db.booking.findUnique({ where: { id }, select: { status: true } });
  const teacherP = participants.find((p) => p.role === "TEACHER");

  return Response.json({
    status: current?.status,
    serverTime: now.getTime(),
    me: { id: user.id, role: access.role, canDraw: access.role === "TEACHER" || !!existing?.canDraw },
    chat: chat.map(serializeChat),
    board: board.map((e) => ({ id: e.id, page: e.page, userId: e.userId, data: e.data })),
    signals: signals.map((s) => ({ id: s.id, from: s.fromUserId, type: s.type, payload: s.payload })),
    signalCursor: maxSignal ? (maxSignal._max.id ?? 0) : undefined,
    teacherPage: teacherP?.boardPage ?? 0,
    typing: participants
      .filter((p) => p.userId !== user.id && p.typingAt && now.getTime() - p.typingAt.getTime() < TYPING_MS)
      .map((p) => names.find((n) => n.id === p.userId)?.name.split(" ")[0] ?? ""),
    participants: participants.map((p) => ({
      userId: p.userId,
      name: names.find((n) => n.id === p.userId)?.name ?? "",
      avatarUrl: names.find((n) => n.id === p.userId)?.avatarUrl ?? null,
      role: p.role,
      online: now.getTime() - p.lastSeenAt.getTime() < ONLINE_MS,
      micOn: p.micOn,
      camOn: p.camOn,
      canDraw: p.role === "TEACHER" || p.canDraw,
    })),
  });
}
