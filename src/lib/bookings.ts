import "server-only";
import { randomUUID } from "crypto";
import type { BookingStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { getSettings } from "./settings";
import { localDay, zonedToUtc } from "./time";
import { lockKey, postJournal, splitAmount } from "./ledger";
import { audit, notify } from "./audit";
import { fmtDateTime } from "./format";
import { BREAK_MINUTES, CLASS_MINUTES, SLOT_MINUTES } from "./pricing";

type Tx = Prisma.TransactionClient;

export class BookingError extends Error {}

const ACTIVE: BookingStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"];
/** Receso obligatorio entre una clase y la siguiente, en milisegundos. */
export const BREAK_MS = BREAK_MINUTES * 60_000;

function slotKey(teacherId: string, startAt: Date) {
  return `${teacherId}|${startAt.toISOString()}`;
}

/**
 * Libera horarios retenidos cuyo pago no se confirmó a tiempo.
 * Las actualizaciones son CONDICIONALES (estado + vencimiento): si el webhook confirmó la reserva
 * en paralelo, Postgres re-evalúa el WHERE tras su commit y este vencimiento no la pisa.
 */
export async function expireStaleHolds(tx: Tx = db) {
  const now = new Date();
  const stale = await tx.booking.findMany({
    where: { status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
    select: { id: true },
  });
  for (const b of stale) {
    const res = await tx.booking.updateMany({
      where: { id: b.id, status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
      data: { status: "EXPIRED", slotKey: null },
    });
    if (res.count === 0) continue;
    await tx.bookingStatusHistory.create({
      data: { bookingId: b.id, fromStatus: "PENDING_PAYMENT", toStatus: "EXPIRED", reason: "Retención vencida sin pago" },
    });
    await tx.paymentOrder.updateMany({ where: { bookingId: b.id, status: "CREATED" }, data: { status: "EXPIRED" } });
  }
  // Inscripciones grupales pendientes vencidas
  const staleSeats = await tx.bookingAttendee.findMany({
    where: { status: "PENDING_PAYMENT", holdExpiresAt: { lt: now }, booking: { modality: "GROUP" } },
    select: { id: true, bookingId: true, studentId: true },
  });
  for (const a of staleSeats) {
    const res = await tx.bookingAttendee.updateMany({
      where: { id: a.id, status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
      data: { status: "CANCELLED" },
    });
    if (res.count === 0) continue;
    await tx.paymentOrder.updateMany({
      where: { bookingId: a.bookingId, studentId: a.studentId, status: "CREATED" },
      data: { status: "EXPIRED" },
    });
  }
}

export type Slot = { startAt: string; endAt: string };

/**
 * Genera horarios disponibles a partir de reglas recurrentes, excepciones y reservas existentes.
 * Solo lectura: una retención vencida (aún no marcada EXPIRED) se considera libre; el vencimiento
 * real se aplica bajo bloqueo al crear la siguiente retención.
 */
export async function getAvailableSlots(teacherId: string, durationMin: number = CLASS_MINUTES, days = 14): Promise<Slot[]> {
  const teacher = await db.teacherProfile.findUnique({
    where: { id: teacherId },
    include: { availability: true, user: { select: { role: true, status: true } } },
  });
  if (!teacher || teacher.status !== "APPROVED" || teacher.user.role !== "TEACHER" || teacher.user.status !== "ACTIVE") return [];
  const now = new Date();
  const from = now;
  const to = new Date(now.getTime() + days * 86400_000);
  const [exceptions, busy] = await Promise.all([
    db.availabilityException.findMany({ where: { teacherId, endAt: { gt: from }, startAt: { lt: to } } }),
    db.booking.findMany({
      where: {
        teacherId,
        endAt: { gt: from },
        startAt: { lt: to },
        OR: [{ status: { in: ["CONFIRMED", "IN_PROGRESS"] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gte: now } }],
      },
      select: { startAt: true, endAt: true },
    }),
  ]);
  const minStart = now.getTime() + teacher.minNoticeHours * 3600_000;
  const blocks = [...exceptions, ...busy];
  const slots: Slot[] = [];
  for (let i = 0; i < days; i++) {
    const day = localDay(now, i);
    for (const rule of teacher.availability.filter((r) => r.weekday === day.weekday)) {
      // Turnos de 60 min: 50 de clase + 10 de receso para el profesor
      for (let m = rule.startMinute; m + durationMin <= rule.endMinute; m += SLOT_MINUTES) {
        const s = zonedToUtc(day.year, day.month, day.day, m);
        const e = new Date(s.getTime() + durationMin * 60000);
        if (s.getTime() < minStart) continue;
        // Se respeta el receso de 10 minutos antes y después de cualquier otra clase o bloqueo
        if (blocks.some((b) => b.startAt.getTime() < e.getTime() + BREAK_MS && b.endAt.getTime() + BREAK_MS > s.getTime())) continue;
        slots.push({ startAt: s.toISOString(), endAt: e.toISOString() });
      }
    }
  }
  return slots;
}

/**
 * Crea una reserva individual con retención temporal del horario y su orden de pago.
 * Bloqueo por profesor + verificación de superposición + clave única de horario:
 * dos solicitudes simultáneas nunca obtienen el mismo turno.
 */
export async function holdIndividualBooking(studentId: string, serviceId: string, startIso: string) {
  const settings = await getSettings();
  const startAt = new Date(startIso);
  if (Number.isNaN(startAt.getTime())) throw new BookingError("Horario inválido");

  const service = await db.teacherService.findUnique({
    where: { id: serviceId },
    include: { teacher: { include: { user: { select: { role: true, status: true } } } }, subject: true },
  });
  if (!service || !service.active || service.modality !== "INDIVIDUAL") throw new BookingError("Servicio no disponible");
  if (service.teacher.status !== "APPROVED" || service.teacher.user.role !== "TEACHER" || service.teacher.user.status !== "ACTIVE") {
    throw new BookingError("El profesor no está habilitado");
  }
  if (service.teacher.userId === studentId) throw new BookingError("No podés reservar tu propia clase");

  // Todas las clases duran 50 minutos, sin importar lo que tenga guardado un servicio antiguo
  const slots = await getAvailableSlots(service.teacherId, CLASS_MINUTES);
  if (!slots.some((s) => s.startAt === startAt.toISOString())) throw new BookingError("Ese horario ya no está disponible");

  const endAt = new Date(startAt.getTime() + CLASS_MINUTES * 60000);
  const holdExpiresAt = new Date(Date.now() + settings.holdMinutes * 60000);
  // El precio es por clase de 50 minutos
  const price = service.price;

  try {
    return await db.$transaction(async (tx) => {
      await lockKey(tx, `teacher:${service.teacherId}`);
      await expireStaleHolds(tx);
      const overlap = await tx.booking.count({
        where: {
          teacherId: service.teacherId,
          status: { in: ACTIVE },
          startAt: { lt: new Date(endAt.getTime() + BREAK_MS) },
          endAt: { gt: new Date(startAt.getTime() - BREAK_MS) },
        },
      });
      if (overlap > 0) throw new BookingError("Ese horario acaba de ser reservado");
      const booking = await tx.booking.create({
        data: {
          teacherId: service.teacherId,
          serviceId: service.id,
          modality: "INDIVIDUAL",
          title: service.title,
          startAt,
          endAt,
          price,
          status: "PENDING_PAYMENT",
          holdExpiresAt,
          slotKey: slotKey(service.teacherId, startAt),
          attendees: { create: { studentId, status: "PENDING_PAYMENT", holdExpiresAt } },
          history: { create: { toStatus: "PENDING_PAYMENT", actorId: studentId, reason: "Checkout iniciado" } },
        },
      });
      const order = await tx.paymentOrder.create({
        data: {
          bookingId: booking.id,
          studentId,
          amount: price,
          processorFee: Math.round((price * settings.processorFeePct) / 100),
          providerRef: `AL-${randomUUID()}`,
        },
      });
      return order.id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new BookingError("Ese horario acaba de ser reservado");
    throw e;
  }
}

/** Inscripción a una clase grupal respetando cupo máximo. */
export async function holdGroupSeat(studentId: string, bookingId: string) {
  const settings = await getSettings();
  const holdExpiresAt = new Date(Date.now() + settings.holdMinutes * 60000);
  return db.$transaction(async (tx) => {
    await lockKey(tx, `booking:${bookingId}`);
    await expireStaleHolds(tx);
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { teacher: { include: { user: { select: { role: true, status: true } } } } },
    });
    if (!booking || booking.modality !== "GROUP" || booking.status !== "CONFIRMED") throw new BookingError("Clase grupal no disponible");
    if (booking.teacher.status !== "APPROVED" || booking.teacher.user.role !== "TEACHER" || booking.teacher.user.status !== "ACTIVE") {
      throw new BookingError("Clase grupal no disponible");
    }
    if (booking.teacher.userId === studentId) throw new BookingError("No podés inscribirte en tu propia clase");
    if (booking.enrollmentClosesAt && booking.enrollmentClosesAt < new Date()) throw new BookingError("La inscripción está cerrada");
    if (booking.startAt < new Date()) throw new BookingError("La clase ya comenzó");
    const existing = await tx.bookingAttendee.findUnique({ where: { bookingId_studentId: { bookingId, studentId } } });
    if (existing?.status === "PAID") throw new BookingError("Ya estás inscripto en esta clase");
    const taken = await tx.bookingAttendee.count({
      where: { bookingId, OR: [{ status: "PAID" }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }], NOT: { studentId } },
    });
    if (taken >= booking.maxSeats) throw new BookingError("No quedan cupos disponibles");
    if (existing) {
      await tx.bookingAttendee.update({ where: { id: existing.id }, data: { status: "PENDING_PAYMENT", holdExpiresAt } });
    } else {
      await tx.bookingAttendee.create({ data: { bookingId, studentId, status: "PENDING_PAYMENT", holdExpiresAt } });
    }
    // Una sola orden pendiente por alumno y clase: las anteriores dejan de ser pagables
    await tx.paymentOrder.updateMany({ where: { bookingId, studentId, status: "CREATED" }, data: { status: "EXPIRED" } });
    const order = await tx.paymentOrder.create({
      data: {
        bookingId,
        studentId,
        amount: booking.price,
        processorFee: Math.round((booking.price * settings.processorFeePct) / 100),
        providerRef: `AL-${randomUUID()}`,
      },
    });
    return order.id;
  });
}

export async function setBookingStatus(tx: Tx, bookingId: string, to: BookingStatus, actorId: string | null, reason = "", extra: Prisma.BookingUpdateInput = {}) {
  const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  const freesSlot = ["CANCELLED", "EXPIRED", "REFUNDED"].includes(to);
  await tx.booking.update({ where: { id: bookingId }, data: { status: to, ...(freesSlot ? { slotKey: null } : {}), ...extra } });
  await tx.bookingStatusHistory.create({ data: { bookingId, fromStatus: b.status, toStatus: to, actorId, reason } });
}

/**
 * Finaliza la clase: registra asistencia y contabiliza 80% profesor (pendiente) y 20% plataforma.
 * El saldo pasa a disponible cuando vence el período de liberación.
 */
export async function completeBooking(bookingId: string, actorId: string, attendedIds?: string[]) {
  const settings = await getSettings();
  await db.$transaction(async (tx) => {
    await lockKey(tx, `booking:${bookingId}`);
    const b = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { attendees: { where: { status: "PAID" } }, teacher: { include: { user: true } } },
    });
    if (!["CONFIRMED", "IN_PROGRESS"].includes(b.status)) throw new BookingError("La clase no puede finalizarse en su estado actual");
    // Regla de negocio en el dominio (no solo en la acción): ningún camino puede liquidar una clase futura.
    const now = new Date();
    if (b.startAt > now) throw new BookingError("Solo podés finalizar la clase después de su hora de inicio.");
    const escrow = await tx.ledgerEntry.aggregate({ where: { bookingId, account: "ESCROW" }, _sum: { amount: true } });
    const gross = escrow._sum.amount ?? 0;
    if (gross > 0) {
      const { commission, teacher } = splitAmount(gross, settings.commissionPct);
      await postJournal(
        tx,
        "CLASS_SETTLEMENT",
        [
          { account: "ESCROW", amount: -gross },
          { account: "TEACHER_PENDING", amount: teacher, teacherId: b.teacherId },
          { account: "PLATFORM_REVENUE", amount: commission },
        ],
        { bookingId, createdById: actorId, memo: `${b.title} · ${100 - settings.commissionPct}/${settings.commissionPct}` },
      );
    }
    if (attendedIds) {
      await tx.bookingAttendee.updateMany({ where: { bookingId, studentId: { in: attendedIds } }, data: { attended: true } });
    }
    // El período de seguridad corre desde el FIN programado de la clase (o desde ahora si terminó tarde)
    const releaseBase = Math.max(now.getTime(), b.endAt.getTime());
    await setBookingStatus(tx, bookingId, "COMPLETED", actorId, "Clase finalizada", {
      completedAt: now,
      releaseAt: new Date(releaseBase + settings.releaseHours * 3600_000),
    });
    for (const a of b.attendees) {
      await notify(a.studentId, "Clase finalizada", `${b.title}: ¡dejá tu reseña al profesor!`, "/panel/alumno/clases", tx);
    }
    await notify(b.teacher.userId, "Clase completada", `Se acreditó tu 80% como saldo pendiente.`, "/panel/profesor/billetera", tx);
    await audit(actorId, "booking.complete", "booking", bookingId, { gross }, tx);
  });
}

export type CancelOptions = {
  /** Si la reserva está CONFIRMADA, exige al menos estas horas de anticipación (se verifica bajo bloqueo). */
  minHoursBeforeConfirmed?: number;
};

/** Cancelación con reembolso al alumno (asiento compensatorio). */
export async function cancelBooking(bookingId: string, actorId: string, reason: string, opts: CancelOptions = {}) {
  await db.$transaction(async (tx) => {
    await lockKey(tx, `booking:${bookingId}`);
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { attendees: true, teacher: true } });
    if (!["PENDING_PAYMENT", "CONFIRMED"].includes(b.status)) throw new BookingError("Esta reserva no puede cancelarse");
    if (opts.minHoursBeforeConfirmed !== undefined && b.status === "CONFIRMED") {
      const hours = (b.startAt.getTime() - Date.now()) / 3600_000;
      if (hours < opts.minHoursBeforeConfirmed) {
        throw new BookingError(`Solo podés cancelar con al menos ${opts.minHoursBeforeConfirmed} h de anticipación.`);
      }
    }
    // Las órdenes aún no pagadas dejan de ser pagables (un pago tardío igual se reembolsaría por webhook)
    await tx.paymentOrder.updateMany({ where: { bookingId, status: "CREATED" }, data: { status: "EXPIRED" } });
    const escrow = await tx.ledgerEntry.aggregate({ where: { bookingId, account: "ESCROW" }, _sum: { amount: true } });
    const paid = escrow._sum.amount ?? 0;
    if (paid > 0) {
      await postJournal(tx, "REFUND", [{ account: "ESCROW", amount: -paid }, { account: "EXTERNAL", amount: paid }], {
        bookingId,
        createdById: actorId,
        memo: reason,
      });
      await tx.paymentOrder.updateMany({ where: { bookingId, status: "PAID" }, data: { status: "REFUNDED" } });
      await tx.bookingAttendee.updateMany({ where: { bookingId, status: "PAID" }, data: { status: "REFUNDED" } });
    }
    await setBookingStatus(tx, bookingId, paid > 0 ? "REFUNDED" : "CANCELLED", actorId, reason, { cancelReason: reason });
    for (const a of b.attendees) {
      await notify(a.studentId, "Reserva cancelada", `${b.title} (${fmtDateTime(b.startAt)}). ${paid > 0 ? "Se registró el reembolso." : ""}`, "/panel/alumno/clases", tx);
    }
    await notify(b.teacher.userId, "Reserva cancelada", `${b.title} (${fmtDateTime(b.startAt)})`, "/panel/profesor/clases", tx);
    await audit(actorId, "booking.cancel", "booking", bookingId, { reason, refunded: paid }, tx);
  });
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "Pendiente de pago",
  CONFIRMED: "Confirmada",
  IN_PROGRESS: "En curso",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
  NO_SHOW: "No asistió",
  DISPUTED: "En disputa",
  REFUNDED: "Reembolsada",
  EXPIRED: "Expirada",
};
