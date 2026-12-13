"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { BookingError, cancelBooking, holdGroupSeat, holdIndividualBooking } from "@/lib/bookings";
import { buildSandboxEvent, processPaymentWebhook, sandboxEnabled } from "@/lib/payments";
import { audit, notify } from "@/lib/audit";
import type { FormState } from "@/components/form";

export async function reserveIndividual(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getUser();
  const back = String(fd.get("back") ?? "/profesores");
  if (!user) redirect(`/login?next=${encodeURIComponent(back)}`);
  if (user.role !== "STUDENT") return { error: "Solo las cuentas de alumno pueden reservar clases." };
  let orderId: string;
  try {
    orderId = await holdIndividualBooking(user.id, String(fd.get("serviceId")), String(fd.get("startAt")));
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/checkout/${orderId}`);
}

export async function joinGroupClass(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect(`/login?next=/clases-grupales`);
  if (user.role !== "STUDENT") return { error: "Solo las cuentas de alumno pueden inscribirse." };
  let orderId: string;
  try {
    orderId = await holdGroupSeat(user.id, String(fd.get("bookingId")));
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/checkout/${orderId}`);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidField(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  return typeof v === "string" && UUID_RE.test(v) ? v : null;
}

/**
 * Pasarela de prueba (sandbox). Simula lo que hará el proveedor real:
 * envía un webhook firmado que el servidor valida antes de confirmar la reserva.
 * SOLO disponible con PAYMENTS_SANDBOX="true": en producción permitiría confirmar reservas sin pagar.
 */
export async function sandboxPay(_: FormState, fd: FormData): Promise<FormState> {
  if (!sandboxEnabled()) return { error: "La pasarela de pagos no está configurada." };
  const user = await requireUser(["STUDENT"]);
  const orderId = uuidField(fd, "orderId");
  if (!orderId) return { error: "Orden no encontrada." };
  const order = await db.paymentOrder.findUnique({ where: { id: orderId } });
  if (!order || order.studentId !== user.id) return { error: "Orden no encontrada." };
  if (order.status !== "CREATED") return { error: "Esta orden ya fue procesada." };
  const method = fd.get("method") === "QR" ? "QR" : "CARD";
  const success = fd.get("outcome") !== "fail";
  const { raw, signature } = buildSandboxEvent(order.providerRef, order.amount, method, success);
  const res = await processPaymentWebhook(raw, signature);
  if (res.status !== 200) return { error: "La pasarela rechazó la operación." };
  revalidatePath(`/checkout/${order.id}`);
  return success ? { ok: "Pago enviado. Esperando confirmación del servidor…" } : { error: "Pago rechazado por la pasarela (simulación)." };
}

export async function studentCancel(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(["STUDENT"]);
  const bookingId = uuidField(fd, "bookingId");
  if (!bookingId) return { error: "Reserva no encontrada." };
  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { attendees: true } });
  if (!booking || !booking.attendees.some((a) => a.studentId === user.id)) return { error: "Reserva no encontrada." };
  if (booking.modality === "GROUP") return { error: "Para clases grupales contactá a soporte." };
  try {
    // La regla de 24 h se verifica dentro del bloqueo de la reserva (el estado puede cambiar en paralelo)
    await cancelBooking(bookingId, user.id, "Cancelada por el alumno", { minHoursBeforeConfirmed: 24 });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/panel/alumno/clases");
  return { ok: "Reserva cancelada." };
}

export async function leaveReview(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(["STUDENT"]);
  const bookingId = uuidField(fd, "bookingId");
  if (!bookingId) return { error: "Solo podés reseñar clases completadas." };
  const rating = Math.max(1, Math.min(5, Math.round(Number(fd.get("rating"))) || 5));
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 500);
  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { attendees: true } });
  if (!booking || booking.status !== "COMPLETED" || !booking.attendees.some((a) => a.studentId === user.id && a.status === "PAID")) {
    return { error: "Solo podés reseñar clases completadas." };
  }
  try {
    await db.review.create({ data: { bookingId, teacherId: booking.teacherId, studentId: user.id, rating, comment } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { error: "Ya dejaste una reseña para esta clase." };
    throw e;
  }
  const agg = await db.review.aggregate({ where: { teacherId: booking.teacherId }, _avg: { rating: true }, _count: true });
  await db.teacherProfile.update({ where: { id: booking.teacherId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
  const teacher = await db.teacherProfile.findUnique({ where: { id: booking.teacherId }, select: { userId: true } });
  if (teacher) {
    await notify(teacher.userId, `Nueva reseña: ${"★".repeat(rating)}`, `${user.name}: ${comment ? `“${comment.slice(0, 120)}”` : `calificó tu clase ${booking.title}.`}`, "/panel/profesor");
  }
  await audit(user.id, "review.create", "booking", bookingId, { rating });
  revalidatePath("/panel/alumno/clases");
  return { ok: "¡Gracias por tu reseña!" };
}

export async function toggleFavorite(fd: FormData) {
  const user = await requireUser(["STUDENT"]);
  const teacherId = uuidField(fd, "teacherId");
  if (!teacherId) return;
  const teacher = await db.teacherProfile.findUnique({ where: { id: teacherId }, select: { slug: true } });
  if (!teacher) return;
  const key = { userId_teacherId: { userId: user.id, teacherId } };
  const exists = await db.favorite.findUnique({ where: key });
  if (exists) await db.favorite.deleteMany({ where: { userId: user.id, teacherId } });
  else await db.favorite.upsert({ where: key, create: { userId: user.id, teacherId }, update: {} });
  // Solo se revalidan rutas propias derivadas del servidor (no un path arbitrario del formulario)
  revalidatePath(`/profesor/${teacher.slug}`);
  revalidatePath("/panel/alumno");
}
