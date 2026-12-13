import "server-only";
import { db } from "./db";
import { notify } from "./audit";
import { fmtTime } from "./format";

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
  };
  g.__aulaliveScheduler = setInterval(tick, TICK_MS);
  g.__aulaliveScheduler.unref?.();
  setTimeout(tick, 15_000).unref?.();
  console.log(`[recordatorios] activos: aviso ${REMINDER_MINUTES} minutos antes de cada clase`);
}
