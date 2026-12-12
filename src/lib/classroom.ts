import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import type { SessionUser } from "./auth";
import { ADMIN_ROLES } from "./auth";

export type ClassroomAccess =
  | { ok: true; role: "TEACHER" | "STUDENT" | "OBSERVER"; booking: NonNullable<Awaited<ReturnType<typeof loadBooking>>> }
  | { ok: false; reason: string };

function loadBooking(bookingId: string) {
  return db.booking.findUnique({
    where: { id: bookingId },
    include: {
      teacher: { include: { user: { select: { id: true, name: true } } } },
      attendees: { where: { status: "PAID" }, include: { student: { select: { id: true, name: true } } } },
      service: { include: { subject: true } },
    },
  });
}

/** Solo participantes autorizados (profesor o alumno con pago confirmado) acceden al aula, dentro de la ventana horaria. */
export async function classroomAccess(bookingId: string, user: SessionUser): Promise<ClassroomAccess> {
  const booking = await loadBooking(bookingId);
  if (!booking) return { ok: false, reason: "La clase no existe." };
  let role: "TEACHER" | "STUDENT" | "OBSERVER" | null = null;
  if (booking.teacher.userId === user.id) role = "TEACHER";
  else if (booking.attendees.some((a) => a.studentId === user.id)) role = "STUDENT";
  else if (ADMIN_ROLES.includes(user.role)) role = "OBSERVER";
  if (!role) return { ok: false, reason: "No estás inscripto en esta clase." };
  if (!["CONFIRMED", "IN_PROGRESS"].includes(booking.status)) {
    return { ok: false, reason: booking.status === "COMPLETED" ? "Esta clase ya finalizó." : "La clase no está habilitada." };
  }
  if (process.env.CLASSROOM_ANY_TIME !== "true" && role !== "OBSERVER") {
    const { classroomEarlyMinutes } = await getSettings();
    const now = Date.now();
    const opens = booking.startAt.getTime() - classroomEarlyMinutes * 60000;
    const closes = booking.endAt.getTime() + 30 * 60000;
    if (now < opens) return { ok: false, reason: `El aula se habilita ${classroomEarlyMinutes} minutos antes del inicio.` };
    if (now > closes) return { ok: false, reason: "La ventana de acceso a esta clase ya cerró." };
  }
  return { ok: true, role, booking };
}

/** Miembros de la clase (profesor, alumnos con pago, administración) pueden ver los archivos aunque la clase haya terminado. */
export async function isClassMember(bookingId: string, user: SessionUser) {
  if (ADMIN_ROLES.includes(user.role)) return true;
  const b = await db.booking.findUnique({
    where: { id: bookingId },
    select: { teacher: { select: { userId: true } }, attendees: { where: { studentId: user.id, status: "PAID" }, select: { studentId: true } } },
  });
  return !!b && (b.teacher.userId === user.id || b.attendees.length > 0);
}
