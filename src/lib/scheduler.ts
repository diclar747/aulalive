import "server-only";
import { db } from "./db";
import { notify } from "./audit";
import { fmtDateTime, fmtTime } from "./format";
import { expireStaleHolds } from "./bookings";

/** Minutos antes del inicio en que se avisa a profesor y alumnos. */
export const REMINDER_MINUTES = 10;
const TICK_MS = 60_000;

type GlobalWithScheduler = typeof globalThis & { __aulaliveScheduler?: NodeJS.Timeout };

/** Envía el recordatorio de las clases que empiezan dentro de los próximos minutos (una sola vez por clase). */
export async function sendClassReminders(now = new Date()) {
  const upcoming = await db.booking.findMany({
    where: {
      status: "CONFIRMED",
      reminderSentAt: null,
      startAt: { gt: new Date(now.getTime() - 5 * 60_000), lte: new Date(now.getTime() + REMINDER_MINUTES * 60_000) },
    },
    select: {
      id: true,
      title: true,
      startAt: true,
      teacher: { select: { userId: true } },
      attendees: { where: { status: "PAID" }, select: { studentId: true } },
    },
    take: 200,
  });
  let sent = 0;
  for (const b of upcoming) {
    // Se "reclama" la clase de forma atómica: si hay dos servidores, solo uno envía.
    const claimed = await db.booking.updateMany({ where: { id: b.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (claimed.count === 0) continue;
    if (b.attendees.length === 0) continue;
    const mins = Math.max(1, Math.round((b.startAt.getTime() - now.getTime()) / 60_000));
    const when = b.startAt.getTime() <= now.getTime() ? "ya empezó" : `empieza en ${mins} min`;
    const link = `/aula/${b.id}`;
    const opts = { urgent: true, tag: `reminder-${b.id}` };
    await notify(b.teacher.userId, `Tu clase ${when} ⏰`, `${b.title} · ${fmtTime(b.startAt)}. Entrá al aula para recibir a tus alumnos.`, link, undefined, opts);
    for (const a of b.attendees) {
      await notify(a.studentId, `Tu clase ${when} ⏰`, `${b.title} · ${fmtTime(b.startAt)}. Tocá para entrar al aula.`, link, undefined, opts);
    }
    sent++;
  }
  return sent;
}

/** Horas después del fin de una clase sin finalizar en que se le recuerda al profesor. */
const FINALIZE_AFTER_HOURS = 1;

/**
 * Recordatorio al profesor: la clase terminó y todavía no la finalizó (sin eso no se acredita su parte).
 * Una sola vez por clase; solo clases que terminaron en los últimos 7 días.
 */
export async function remindPendingFinalization(now = new Date()) {
  const due = await db.booking.findMany({
    where: {
      status: { in: ["CONFIRMED", "IN_PROGRESS"] },
      finalizeReminderAt: null,
      endAt: { lte: new Date(now.getTime() - FINALIZE_AFTER_HOURS * 3600_000), gt: new Date(now.getTime() - 7 * 86400_000) },
      attendees: { some: { status: "PAID" } },
    },
    select: { id: true, title: true, startAt: true, teacher: { select: { userId: true } } },
    take: 200,
  });
  let sent = 0;
  for (const b of due) {
    const claimed = await db.booking.updateMany({ where: { id: b.id, finalizeReminderAt: null }, data: { finalizeReminderAt: now } });
    if (claimed.count === 0) continue;
    await notify(
      b.teacher.userId,
      "Finalizá tu clase para cobrar 💰",
      `${b.title} (${fmtDateTime(b.startAt)}) ya terminó. Marcá la asistencia y confirmá la finalización para que tu parte se acredite.`,
      "/panel/profesor/clases",
      undefined,
      { tag: `finalize-${b.id}` },
    );
    sent++;
  }
  return sent;
}

/** Aviso al profesor cuando una clase grupal cierra la inscripción sin llegar al mínimo de alumnos. */
export async function alertLowEnrollment(now = new Date()) {
  const closed = await db.booking.findMany({
    where: { modality: "GROUP", status: "CONFIRMED", minSeatsAlertAt: null, minSeats: { gt: 1 }, enrollmentClosesAt: { lte: now }, startAt: { gt: now } },
    select: { id: true, title: true, startAt: true, minSeats: true, teacher: { select: { userId: true } }, _count: { select: { attendees: { where: { status: "PAID" } } } } },
    take: 200,
  });
  let sent = 0;
  for (const b of closed) {
    const claimed = await db.booking.updateMany({ where: { id: b.id, minSeatsAlertAt: null }, data: { minSeatsAlertAt: now } });
    if (claimed.count === 0) continue;
    const paid = b._count.attendees;
    if (paid >= b.minSeats) continue;
    await notify(
      b.teacher.userId,
      "Clase grupal sin el mínimo de alumnos",
      `${b.title} (${fmtDateTime(b.startAt)}) cerró la inscripción con ${paid} de ${b.minSeats} alumnos mínimos. Podés darla igual o cancelarla desde “Mis clases” (los alumnos reciben el reembolso).`,
      "/panel/profesor/clases",
      undefined,
      { urgent: true, tag: `minseats-${b.id}` },
    );
    sent++;
  }
  return sent;
}

/** Arranca el ciclo de tareas programadas (una vez por proceso del servidor). */
export function startScheduler() {
  const g = globalThis as GlobalWithScheduler;
  if (g.__aulaliveScheduler) return;
  const tick = async () => {
    try {
      const n = await sendClassReminders();
      if (n > 0) console.log(`[recordatorios] avisos enviados para ${n} clase(s)`);
    } catch (e) {
      console.warn("[recordatorios] error:", (e as Error).message);
    }
    // Reservas abandonadas en el pago: liberan el horario aunque nadie abra el checkout.
    await expireStaleHolds().catch((e) => console.warn("[reservas] error al vencer retenciones:", (e as Error).message));
    try {
      const f = await remindPendingFinalization();
      const m = await alertLowEnrollment();
      if (f + m > 0) console.log(`[recordatorios] finalizar: ${f} · grupales sin mínimo: ${m}`);
    } catch (e) {
      console.warn("[recordatorios] error en seguimientos:", (e as Error).message);
    }
  };
  g.__aulaliveScheduler = setInterval(tick, TICK_MS);
  g.__aulaliveScheduler.unref?.();
  setTimeout(tick, 15_000).unref?.();
  console.log(`[recordatorios] activos: aviso ${REMINDER_MINUTES} minutos antes de cada clase`);
}
