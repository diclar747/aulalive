import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { lockKey, postJournal } from "./ledger";
import { setBookingStatus } from "./bookings";
import { audit, notify } from "./audit";
import { fmtDateTime, gs } from "./format";

type Tx = Prisma.TransactionClient;

function secret() {
  const s = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!s) throw new Error("PAYMENT_WEBHOOK_SECRET no configurado");
  return s;
}

/** Pasarela simulada habilitada SOLO con PAYMENTS_SANDBOX="true" (nunca en producción con cobros reales). */
export function sandboxEnabled() {
  return process.env.PAYMENTS_SANDBOX === "true";
}

export function signPayload(raw: string) {
  return createHmac("sha256", secret()).update(raw).digest("hex");
}

function validSignature(raw: string, signature: string | null) {
  if (!signature) return false;
  const expected = Buffer.from(signPayload(raw), "hex");
  const got = Buffer.from(signature, "hex");
  return expected.length === got.length && timingSafeEqual(expected, got);
}

const eventSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.enum(["payment.succeeded", "payment.failed"]),
  data: z.object({
    providerRef: z.string().min(1).max(200),
    amount: z.number().int(),
    method: z.enum(["QR", "CARD"]),
  }),
});

export type WebhookEvent = z.infer<typeof eventSchema>;

const ACTIVE_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"] as const;

/**
 * Procesa un webhook de la pasarela. Es la ÚNICA vía que confirma pagos:
 * el retorno del navegador no se considera prueba de pago.
 *
 * - La firma se valida ANTES de escribir nada (un evento sin firma no puede "ocupar" un eventId).
 * - El registro del evento y su efecto se guardan en la MISMA transacción: si el procesamiento
 *   falla, no queda rastro y el reintento de la pasarela vuelve a procesarlo.
 * - Idempotente por eventId (único) y por estado de la orden.
 */
export async function processPaymentWebhook(raw: string, signature: string | null) {
  if (!validSignature(raw, signature)) {
    console.warn("[payments] webhook con firma inválida rechazado");
    return { status: 401, body: { error: "Firma inválida" } };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { status: 400, body: { error: "JSON inválido" } };
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) return { status: 400, body: { error: "Evento inválido" } };
  const event = parsed.data;

  try {
    const result = await db.$transaction(
      async (tx) => {
        const hook = await tx.paymentWebhook.create({
          data: { eventId: event.id, type: event.type, payload: event as unknown as Prisma.InputJsonValue, signatureOk: true },
        });
        const result = await applyEvent(tx, event);
        await tx.paymentWebhook.update({ where: { id: hook.id }, data: { result } });
        return result;
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    return { status: 200, body: { ok: true, result } };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      // ¿Duplicado del mismo evento (entrega repetida / concurrente)? Entonces ya fue procesado.
      const existing = await db.paymentWebhook.findUnique({ where: { eventId: event.id } });
      if (existing) return { status: 200, body: { ok: true, duplicate: true } };
    }
    throw e;
  }
}

async function applyEvent(tx: Tx, event: WebhookEvent): Promise<string> {
  const order = await tx.paymentOrder.findUnique({
    where: { providerRef: event.data.providerRef },
    select: { id: true, bookingId: true, booking: { select: { teacherId: true } } },
  });
  if (!order) return "orden inexistente";

  // Mismo orden de bloqueo que las reservas (profesor → reserva) + bloqueo de fila:
  // ninguna retención, vencimiento o cancelación concurrente puede pisar esta confirmación.
  await lockKey(tx, `teacher:${order.booking.teacherId}`);
  await lockKey(tx, `booking:${order.bookingId}`);
  await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE "id" = ${order.bookingId}::uuid FOR UPDATE`;

  const fresh = await tx.paymentOrder.findUniqueOrThrow({ where: { id: order.id } });
  if (fresh.status === "PAID" || fresh.status === "REFUNDED") return "ya procesado";

  if (event.type === "payment.failed") {
    if (fresh.status !== "CREATED") return "ignorado: la orden no está pendiente";
    await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "FAILED" } });
    return "pago rechazado";
  }
  if (event.data.amount !== fresh.amount) {
    await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "FAILED" } });
    await audit(
      null,
      "payment.amount_mismatch",
      "payment_order",
      order.id,
      { got: event.data.amount, expected: fresh.amount, providerRef: fresh.providerRef, requiresManualReview: true },
      tx,
    );
    return "importe no coincide (revisión manual)";
  }

  const booking = await tx.booking.findUniqueOrThrow({ where: { id: order.bookingId }, include: { teacher: true } });
  const now = new Date();
  await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "PAID", paidAt: now, method: event.data.method } });
  await postJournal(tx, "PAYMENT", [{ account: "EXTERNAL", amount: -fresh.amount }, { account: "ESCROW", amount: fresh.amount }], {
    bookingId: booking.id,
    paymentOrderId: order.id,
    memo: `Pago ${event.data.method} ${fresh.providerRef}`,
  });

  // ¿El lugar sigue siendo válido?
  let seatOk = true;
  let duplicate = false;
  if (booking.modality === "INDIVIDUAL") {
    if (booking.status === "PENDING_PAYMENT") {
      // Bajo los bloqueos del profesor y de la fila nadie pudo tomar este horario (conserva su slotKey).
      await setBookingStatus(tx, booking.id, "CONFIRMED", null, "Pago confirmado por webhook", { holdExpiresAt: null });
    } else if (booking.status === "EXPIRED") {
      seatOk = await lateSlotStillFree(tx, booking, now);
      if (seatOk) {
        await setBookingStatus(tx, booking.id, "CONFIRMED", null, "Pago tardío aceptado: horario libre", {
          holdExpiresAt: null,
          slotKey: `${booking.teacherId}|${booking.startAt.toISOString()}`,
        });
      }
    } else if (booking.status !== "CONFIRMED") {
      seatOk = false;
    }
  } else {
    const mine = await tx.bookingAttendee.findUnique({
      where: { bookingId_studentId: { bookingId: booking.id, studentId: fresh.studentId } },
    });
    if (mine?.status === "PAID") {
      // Segunda orden pagada por el mismo alumno para la misma clase: se reembolsa, el cupo ya es suyo.
      seatOk = false;
      duplicate = true;
    } else {
      const paidSeats = await tx.bookingAttendee.count({ where: { bookingId: booking.id, status: "PAID" } });
      seatOk = booking.status === "CONFIRMED" && booking.startAt > now && paidSeats < booking.maxSeats;
    }
  }

  if (!seatOk) {
    // Reembolso automático: el pago llegó pero el lugar ya no existe (o es un pago duplicado)
    await postJournal(tx, "REFUND", [{ account: "ESCROW", amount: -fresh.amount }, { account: "EXTERNAL", amount: fresh.amount }], {
      bookingId: booking.id,
      paymentOrderId: order.id,
      memo: duplicate ? "Reembolso automático: pago duplicado" : "Reembolso automático: horario no disponible",
    });
    await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
    if (!duplicate) {
      await tx.bookingAttendee.updateMany({ where: { bookingId: booking.id, studentId: fresh.studentId }, data: { status: "REFUNDED" } });
    }
    await notify(
      fresh.studentId,
      "Pago reembolsado",
      duplicate ? "Ya tenías un lugar pago en esta clase. Se registró el reembolso del pago duplicado." : "El horario ya no estaba disponible. Se registró el reembolso.",
      "/panel/alumno/pagos",
      tx,
    );
    await audit(null, "payment.auto_refund", "payment_order", order.id, { amount: fresh.amount, duplicate }, tx);
    return duplicate ? "reembolsado (duplicado)" : "reembolsado";
  }

  await tx.bookingAttendee.updateMany({
    where: { bookingId: booking.id, studentId: fresh.studentId },
    data: { status: "PAID", holdExpiresAt: null },
  });
  await notify(fresh.studentId, "¡Reserva confirmada!", `${booking.title} · ${fmtDateTime(booking.startAt)}`, "/panel/alumno/clases", tx);
  await notify(booking.teacher.userId, "Nueva reserva", `${booking.title} · ${fmtDateTime(booking.startAt)} · ${gs(fresh.amount)}`, "/panel/profesor/clases", tx);
  await audit(null, "payment.confirmed", "payment_order", order.id, { amount: fresh.amount, method: event.data.method }, tx);
  return "confirmado";
}

/** Un pago tardío solo reactiva la reserva si la clase es futura, el profesor sigue habilitado y nada ocupa el horario. */
async function lateSlotStillFree(
  tx: Tx,
  booking: Prisma.BookingGetPayload<{ include: { teacher: true } }>,
  now: Date,
) {
  if (booking.startAt <= now) return false;
  if (booking.teacher.status !== "APPROVED") return false;
  const [conflict, sameKey, blocked] = await Promise.all([
    tx.booking.count({
      where: {
        teacherId: booking.teacherId,
        id: { not: booking.id },
        status: { in: [...ACTIVE_STATUSES] },
        startAt: { lt: booking.endAt },
        endAt: { gt: booking.startAt },
      },
    }),
    tx.booking.count({ where: { slotKey: `${booking.teacherId}|${booking.startAt.toISOString()}`, id: { not: booking.id } } }),
    tx.availabilityException.count({
      where: { teacherId: booking.teacherId, startAt: { lt: booking.endAt }, endAt: { gt: booking.startAt } },
    }),
  ]);
  return conflict === 0 && sameKey === 0 && blocked === 0;
}

/** Pasarela de prueba: construye y firma un evento como lo haría el proveedor real. */
export function buildSandboxEvent(providerRef: string, amount: number, method: "QR" | "CARD", success = true) {
  if (!sandboxEnabled()) throw new Error("Pasarela de prueba deshabilitada (PAYMENTS_SANDBOX)");
  const event: WebhookEvent = {
    id: `evt_${randomUUID()}`,
    type: success ? "payment.succeeded" : "payment.failed",
    data: { providerRef, amount, method },
  };
  const raw = JSON.stringify(event);
  return { raw, signature: signPayload(raw) };
}
