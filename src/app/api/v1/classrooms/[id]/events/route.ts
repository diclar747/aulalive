import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getUser } from "@/lib/auth";
import { classroomAccess } from "@/lib/classroom";
import { db } from "@/lib/db";
import { BookingError, completeBooking } from "@/lib/bookings";

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("chat"),
    body: z.string().trim().max(4000).default(""),
    fileId: z.string().uuid().optional(),
    replyToId: z.number().int().positive().optional(),
  }),
  z.object({ type: z.literal("react"), messageId: z.number().int().positive(), emoji: z.string().min(1).max(16) }),
  z.object({ type: z.literal("delete"), messageId: z.number().int().positive() }),
  z.object({ type: z.literal("typing") }),
  z.object({ type: z.literal("page"), page: z.number().int().min(0).max(49) }),
  z.object({ type: z.literal("board"), page: z.number().int().min(0).max(49), data: z.record(z.string(), z.unknown()) }),
  z.object({ type: z.literal("signal"), to: z.string().uuid(), kind: z.enum(["description", "candidate", "bye"]), payload: z.unknown() }),
  z.object({ type: z.literal("state"), micOn: z.boolean(), camOn: z.boolean() }),
  z.object({ type: z.literal("permissions"), canDraw: z.boolean() }),
  z.object({ type: z.literal("end") }),
]);

export async function POST(req: Request, ctx: RouteContext<"/api/v1/classrooms/[id]/events">) {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const access = await classroomAccess(id, user);
  if (!access.ok) return Response.json({ error: access.reason }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Evento inválido" }, { status: 400 });
  const ev = parsed.data;
  const isTeacher = access.role === "TEACHER";
  if (access.role === "OBSERVER" && ev.type !== "signal") return Response.json({ error: "Modo observador" }, { status: 403 });

  switch (ev.type) {
    case "chat": {
      if (!ev.body && !ev.fileId) return Response.json({ error: "Mensaje vacío" }, { status: 400 });
      if (ev.fileId) {
        const f = await db.classroomFile.findFirst({ where: { id: ev.fileId, bookingId: id, userId: user.id } });
        if (!f) return Response.json({ error: "Archivo inválido" }, { status: 400 });
      }
      if (ev.replyToId && !(await db.chatMessage.findFirst({ where: { id: ev.replyToId, bookingId: id } }))) {
        return Response.json({ error: "Mensaje original inexistente" }, { status: 400 });
      }
      const m = await db.chatMessage.create({ data: { bookingId: id, userId: user.id, body: ev.body, fileId: ev.fileId, replyToId: ev.replyToId } });
      await db.classroomParticipant.updateMany({ where: { bookingId: id, userId: user.id }, data: { typingAt: null } });
      return Response.json({ ok: true, id: m.id });
    }
    case "react": {
      const m = await db.chatMessage.findFirst({ where: { id: ev.messageId, bookingId: id, deletedAt: null, kind: "USER" } });
      if (!m) return Response.json({ error: "Mensaje inexistente" }, { status: 404 });
      const key = { messageId_userId_emoji: { messageId: m.id, userId: user.id, emoji: ev.emoji } };
      const had = await db.chatReaction.findUnique({ where: key });
      await db.$transaction([
        had ? db.chatReaction.delete({ where: key }) : db.chatReaction.create({ data: { messageId: m.id, userId: user.id, emoji: ev.emoji } }),
        db.chatMessage.update({ where: { id: m.id }, data: { updatedAt: new Date() } }),
      ]);
      break;
    }
    case "delete": {
      const m = await db.chatMessage.findFirst({ where: { id: ev.messageId, bookingId: id, kind: "USER" } });
      if (!m) return Response.json({ error: "Mensaje inexistente" }, { status: 404 });
      if (m.userId !== user.id && !isTeacher) return Response.json({ error: "Solo podés eliminar tus mensajes" }, { status: 403 });
      await db.chatMessage.update({ where: { id: m.id }, data: { deletedAt: new Date(), body: "", fileId: null } });
      break;
    }
    case "typing":
      await db.classroomParticipant.updateMany({ where: { bookingId: id, userId: user.id }, data: { typingAt: new Date() } });
      break;
    case "page":
      await db.classroomParticipant.updateMany({ where: { bookingId: id, userId: user.id }, data: { boardPage: ev.page } });
      break;
    case "board": {
      if (!isTeacher) {
        const p = await db.classroomParticipant.findUnique({ where: { bookingId_userId: { bookingId: id, userId: user.id } } });
        if (!p?.canDraw) return Response.json({ error: "El profesor no habilitó la pizarra para alumnos" }, { status: 403 });
      }
      const size = JSON.stringify(ev.data).length;
      if (size > 2_500_000) return Response.json({ error: "Elemento demasiado grande" }, { status: 413 });
      const kind = ev.data.kind;
      if (typeof ev.data.uid !== "string" || ev.data.uid.length > 40) return Response.json({ error: "Elemento inválido" }, { status: 400 });
      if ((kind === "clear" || (kind === "delete" && ev.data.clear === true)) && !isTeacher) return Response.json({ error: "Solo el profesor puede limpiar la pizarra" }, { status: 403 });
      if (kind === "image" && (typeof ev.data.src !== "string" || !/^(\/api\/v1\/files\/[0-9a-f-]{36}|data:image\/(png|jpe?g|gif|webp);base64,)/i.test(ev.data.src))) {
        return Response.json({ error: "Imagen inválida" }, { status: 400 });
      }
      // Los alumnos solo pueden borrar, restaurar o mover lo que dibujaron ellos
      if (!isTeacher && (kind === "delete" || kind === "restore" || kind === "move")) {
        const targets = Array.isArray(ev.data.targets) ? (ev.data.targets as unknown[]).filter((t): t is string => typeof t === "string") : [];
        if (!targets.length || targets.length > 500) return Response.json({ error: "Elemento inválido" }, { status: 400 });
        const others = await db.whiteboardEvent.findMany({ where: { bookingId: id, userId: { not: user.id } }, select: { data: true } });
        const foreign = new Set(others.map((o) => (o.data as { uid?: string }).uid));
        if (targets.some((t) => foreign.has(t))) return Response.json({ error: "Solo podés modificar lo que dibujaste vos" }, { status: 403 });
      }
      const row = await db.whiteboardEvent.create({ data: { bookingId: id, userId: user.id, page: ev.page, data: ev.data as Prisma.InputJsonValue } });
      return Response.json({ ok: true, id: row.id });
    }
    case "signal": {
      const target = await db.classroomParticipant.findUnique({ where: { bookingId_userId: { bookingId: id, userId: ev.to } } });
      if (!target) return Response.json({ error: "Participante inexistente" }, { status: 404 });
      await db.rtcSignal.create({ data: { bookingId: id, fromUserId: user.id, toUserId: ev.to, type: ev.kind, payload: (ev.payload ?? {}) as Prisma.InputJsonValue } });
      break;
    }
    case "state":
      await db.classroomParticipant.updateMany({ where: { bookingId: id, userId: user.id }, data: { micOn: ev.micOn, camOn: ev.camOn } });
      break;
    case "permissions":
      if (!isTeacher) return Response.json({ error: "Solo el profesor" }, { status: 403 });
      await db.classroomParticipant.updateMany({ where: { bookingId: id, role: "STUDENT" }, data: { canDraw: ev.canDraw } });
      await db.chatMessage.create({ data: { bookingId: id, kind: "SYSTEM", body: ev.canDraw ? "El profesor habilitó la pizarra para los alumnos" : "El profesor restringió la pizarra" } });
      break;
    case "end": {
      if (!isTeacher) return Response.json({ error: "Solo el profesor puede finalizar la clase" }, { status: 403 });
      const joined = await db.classroomParticipant.findMany({ where: { bookingId: id, role: "STUDENT" }, select: { userId: true } });
      try {
        await completeBooking(id, user.id, joined.map((j) => j.userId));
      } catch (e) {
        if (e instanceof BookingError) return Response.json({ error: e.message }, { status: 409 });
        throw e;
      }
      await db.chatMessage.create({ data: { bookingId: id, kind: "SYSTEM", body: "El profesor finalizó la clase. ¡Gracias por participar!" } });
      break;
    }
  }
  return Response.json({ ok: true });
}
