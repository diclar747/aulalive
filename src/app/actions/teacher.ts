"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit, notify } from "@/lib/audit";
import { lockKey, postJournal, teacherBalances } from "@/lib/ledger";
import { BREAK_MS, BookingError, cancelBooking, completeBooking, expireStaleHolds } from "@/lib/bookings";
import { CLASS_MINUTES, MAX_CLASS_PRICE, MIN_CLASS_PRICE, PRICE_STEP, groupSeatPrice } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { gs, WEEKDAYS, minutesToHHMM, fmtDateTime } from "@/lib/format";
import { zonedToUtc } from "@/lib/time";
import type { FormState } from "@/components/form";
import { parseTeacherSubjects } from "@/lib/teacher-subjects";

// ───────────── Utilidades ─────────────

const ACTIVE_BOOKING = ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"] as const;

const BANKS = [
  "Banco Itaú",
  "Banco Continental",
  "Visión Banco",
  "ueno bank",
  "Banco GNB",
  "Banco Familiar",
  "Sudameris",
  "BASA",
  "Banco Nacional de Fomento",
  "Otro",
] as const;

const ACCOUNT_TYPES = ["Caja de ahorro", "Cuenta corriente"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idSchema = z.string().regex(UUID_RE, "Identificador inválido");

/** Sesión de profesor + perfil propio. Toda acción parte de aquí (nunca de ids del formulario). */
async function teacherContext() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id } });
  return { user, teacher };
}

function firstError(e: z.ZodError) {
  return e.issues[0]?.message ?? "Datos inválidos";
}

function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

/** "150.000" / "150000" / "Gs. 150.000" → 150000 (entero) o NaN */
function parseGs(raw: string): number {
  const clean = raw.replace(/gs\.?/i, "").replace(/[.\s]/g, "").trim();
  if (!/^\d+$/.test(clean)) return NaN;
  return Number(clean);
}

function parseDateParts(raw: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

function parseMinutes(raw: string) {
  const m = /^(\d{2}):(\d{2})$/.exec(raw);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

async function usersWithRoles(roles: Role[], tx: Prisma.TransactionClient = db) {
  return tx.user.findMany({ where: { role: { in: roles }, status: "ACTIVE" }, select: { id: true } });
}

function refresh(slug?: string) {
  revalidatePath("/panel/profesor", "layout");
  if (slug) revalidatePath(`/profesor/${slug}`);
}

function mask(v: string) {
  return v.length <= 4 ? "****" : `${"*".repeat(Math.max(0, v.length - 4))}${v.slice(-4)}`;
}

// ───────────── Perfil ─────────────

const profileSchema = z.object({
  headline: z.string().trim().max(120, "El titular admite hasta 120 caracteres"),
  bio: z.string().trim().max(3000, "La biografía admite hasta 3000 caracteres"),
  city: z.string().trim().max(80, "Ciudad demasiado larga"),
  languages: z.string().trim().min(2, "Indicá al menos un idioma").max(120, "Idiomas: máximo 120 caracteres"),
  education: z.string().trim().max(300, "Formación: máximo 300 caracteres"),
  experienceYears: z.coerce.number().int("Años de experiencia inválidos").min(0, "Años de experiencia inválidos").max(60, "Años de experiencia inválidos"),
  levels: z.string().trim().max(200, "Niveles: máximo 200 caracteres"),
  minNoticeHours: z.coerce.number().int("Anticipación inválida").min(0, "Anticipación inválida").max(168, "La anticipación máxima es 168 horas"),
});

export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const parsed = profileSchema.safeParse({
    headline: str(fd, "headline"),
    bio: str(fd, "bio"),
    city: str(fd, "city"),
    languages: str(fd, "languages"),
    education: str(fd, "education"),
    experienceYears: str(fd, "experienceYears") || "0",
    levels: str(fd, "levels"),
    minNoticeHours: str(fd, "minNoticeHours") || "0",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const data = parsed.data;
  const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => teacher[k] !== data[k]);
  if (changed.length === 0) return { ok: "No hay cambios para guardar." };
  await db.teacherProfile.update({ where: { id: teacher.id }, data });
  await audit(user.id, "teacher.profile.update", "teacher", teacher.id, { fields: changed });
  refresh(teacher.slug);
  return { ok: "Perfil actualizado." };
}

export async function updateTeacherSubjectsAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const parsed = await parseTeacherSubjects(fd);
  if ("error" in parsed) return { error: parsed.error };
  await db.teacherProfile.update({ where: { id: teacher.id }, data: { subjects: { set: parsed.ids.map((id) => ({ id })) } } });
  await audit(user.id, "teacher.subjects.update", "teacher", teacher.id, { count: parsed.ids.length });
  refresh(teacher.slug);
  return { ok: "Materias actualizadas." };
}

export async function submitForReviewAction(_: FormState, fd: FormData): Promise<FormState> {
  void fd;
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  if (!["DRAFT", "REJECTED", "NEEDS_UPDATE"].includes(teacher.status)) {
    return { error: "Tu perfil no puede enviarse a revisión en su estado actual." };
  }
  const missing: string[] = [];
  if (teacher.headline.trim().length < 10) missing.push("titular (mín. 10 caracteres)");
  if (teacher.bio.trim().length < 80) missing.push("biografía (mín. 80 caracteres)");
  if (!teacher.city.trim()) missing.push("ciudad");
  if (!teacher.education.trim()) missing.push("formación");
  if (!teacher.levels.trim()) missing.push("niveles que enseñás");
  if ((await db.teacherProfile.count({ where: { id: teacher.id, subjects: { some: {} } } })) === 0) missing.push("materias que enseñás");
  if (missing.length) return { error: `Completá y guardá: ${missing.join(", ")}.` };

  const ok = await db.$transaction(async (tx) => {
    const res = await tx.teacherProfile.updateMany({
      where: { id: teacher.id, status: { in: ["DRAFT", "REJECTED", "NEEDS_UPDATE"] } },
      data: { status: "SUBMITTED" },
    });
    if (res.count === 0) return false;
    const admins = await usersWithRoles(["SUPER_ADMIN", "MODERATOR"], tx);
    for (const a of admins) {
      await notify(a.id, "Perfil de profesor para revisar", `${user.name} envió su perfil a revisión.`, "/panel/admin/profesores", tx);
    }
    await audit(user.id, "teacher.submit", "teacher", teacher.id, { from: teacher.status }, tx);
    return true;
  });
  if (!ok) return { error: "El estado de tu perfil cambió. Recargá la página." };
  refresh(teacher.slug);
  return { ok: "¡Listo! Tu perfil fue enviado a revisión. Te avisaremos por notificación." };
}

const bankSchema = z.object({
  holderName: z.string().trim().min(3, "Ingresá el nombre del titular").max(120, "Nombre del titular demasiado largo"),
  holderDoc: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z.\-]{4,20}$/, "Documento inválido (CI o RUC)"),
  bank: z.enum(BANKS, { error: "Seleccioná un banco" }),
  accountType: z.enum(ACCOUNT_TYPES, { error: "Seleccioná el tipo de cuenta" }),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9\-]{4,30}$/, "Número de cuenta inválido (solo números y guiones)"),
  alias: z.string().trim().max(60, "Alias demasiado largo"),
});

export async function saveBankAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const parsed = bankSchema.safeParse({
    holderName: str(fd, "holderName"),
    holderDoc: str(fd, "holderDoc"),
    bank: str(fd, "bank"),
    accountType: str(fd, "accountType"),
    accountNumber: str(fd, "accountNumber"),
    alias: str(fd, "alias"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const data = parsed.data;

  return db.$transaction(async (tx): Promise<FormState> => {
    await lockKey(tx, `wallet:${teacher.id}`);
    const current = await tx.bankAccount.findUnique({ where: { teacherId: teacher.id } });
    if (current) {
      const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => current[k] !== data[k]);
      if (changed.length === 0) return { ok: "Los datos bancarios no cambiaron." };
      // Cualquier cambio invalida la verificación previa
      await tx.bankAccount.update({ where: { id: current.id }, data: { ...data, verifiedAt: null } });
      await audit(user.id, "teacher.bank.update", "bankAccount", current.id, {
        fields: changed,
        bank: data.bank,
        accountNumber: mask(data.accountNumber),
        previousVerified: !!current.verifiedAt,
      }, tx);
    } else {
      const created = await tx.bankAccount.create({ data: { ...data, teacherId: teacher.id, verifiedAt: null } });
      await audit(user.id, "teacher.bank.create", "bankAccount", created.id, { bank: data.bank, accountNumber: mask(data.accountNumber) }, tx);
    }
    const finance = await usersWithRoles(["SUPER_ADMIN", "FINANCE"], tx);
    for (const f of finance) {
      await notify(f.id, "Datos bancarios para verificar", `${user.name} actualizó su cuenta bancaria (${data.bank}).`, "/panel/admin/retiros", tx);
    }
    refresh();
    return { ok: "Cuenta bancaria guardada. Finanzas la verificará antes del próximo pago." };
  });
}

// ───────────── Servicios ─────────────

const serviceSchema = z
  .object({
    title: z.string().trim().min(5, "El título debe tener al menos 5 caracteres").max(100, "Título demasiado largo"),
    subjectId: idSchema,
    level: z.string().trim().min(2, "Indicá el nivel").max(60, "Nivel demasiado largo"),
    language: z.string().trim().min(2, "Indicá el idioma").max(60, "Idioma demasiado largo"),
    description: z.string().trim().max(2000, "Descripción: máximo 2000 caracteres"),
    modality: z.enum(["INDIVIDUAL", "GROUP"], { error: "Modalidad inválida" }),
    // Siempre se ingresa el precio de la clase INDIVIDUAL de 50 minutos; la grupal se calcula al 50% por alumno
    price: z
      .number({ error: "Ingresá el precio de tu clase individual en guaraníes" })
      .int("El precio debe ser un número entero de guaraníes")
      .min(MIN_CLASS_PRICE, `El precio mínimo de una clase es ${gs(MIN_CLASS_PRICE)}`)
      .max(MAX_CLASS_PRICE, `El precio máximo es ${gs(MAX_CLASS_PRICE)}`)
      .refine((v) => v % PRICE_STEP === 0, `El precio debe ser múltiplo de ${gs(PRICE_STEP)} (ej.: 35.000)`),
    maxSeats: z.coerce.number().int("Cupo inválido"),
    minSeats: z.coerce.number().int("Cupo inválido"),
    requirements: z.string().trim().max(1000, "Requisitos: máximo 1000 caracteres"),
  })
  .transform((s) =>
    s.modality === "GROUP"
      ? { ...s, durationMin: CLASS_MINUTES, price: groupSeatPrice(s.price), priceUnit: "PER_PARTICIPANT" as const }
      : { ...s, durationMin: CLASS_MINUTES, priceUnit: "PER_CLASS" as const, maxSeats: 1, minSeats: 1 },
  )
  .refine((s) => s.modality === "INDIVIDUAL" || (s.maxSeats >= 2 && s.maxSeats <= 50), "En clases grupales el cupo máximo debe estar entre 2 y 50")
  .refine((s) => s.modality === "INDIVIDUAL" || (s.minSeats >= 1 && s.minSeats <= s.maxSeats), "El cupo mínimo debe ser al menos 1 y no superar el máximo");

export async function saveServiceAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = str(fd, "id");
  if (id && !UUID_RE.test(id)) return { error: "Servicio inválido." };

  const parsed = serviceSchema.safeParse({
    title: str(fd, "title"),
    subjectId: str(fd, "subjectId"),
    level: str(fd, "level"),
    language: str(fd, "language"),
    description: str(fd, "description"),
    modality: str(fd, "modality"),
    price: parseGs(str(fd, "price")),
    maxSeats: str(fd, "maxSeats") || "1",
    minSeats: str(fd, "minSeats") || "1",
    requirements: str(fd, "requirements"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const data = parsed.data;
  const groupNote = data.modality === "GROUP" ? ` Cada alumno pagará ${gs(data.price)} (50% de tu precio individual).` : "";

  const subject = await db.subject.findFirst({ where: { id: data.subjectId, active: true } });
  if (!subject) return { error: "Seleccioná una materia válida." };

  if (id) {
    const existing = await db.teacherService.findFirst({ where: { id, teacherId: teacher.id } });
    if (!existing) return { error: "Servicio no encontrado." };
    await db.teacherService.update({ where: { id: existing.id }, data });
    await audit(user.id, "teacher.service.update", "teacherService", existing.id, {
      title: data.title,
      price: data.price,
      ...(existing.price !== data.price ? { previousPrice: existing.price } : {}),
    });
    refresh(teacher.slug);
    return { ok: `Servicio actualizado.${groupNote} Las reservas existentes conservan su precio original.` };
  }

  const count = await db.teacherService.count({ where: { teacherId: teacher.id } });
  if (count >= 30) return { error: "Alcanzaste el máximo de 30 servicios." };
  const created = await db.teacherService.create({ data: { ...data, teacherId: teacher.id, active: true } });
  await audit(user.id, "teacher.service.create", "teacherService", created.id, { title: data.title, price: data.price, modality: data.modality });
  refresh(teacher.slug);
  return {
    ok: (teacher.status === "APPROVED"
      ? "Servicio publicado."
      : "Servicio guardado. Se mostrará a los alumnos cuando tu perfil esté aprobado.") + groupNote,
  };
}

export async function toggleServiceAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "id"));
  if (!id.success) return { error: "Servicio inválido." };
  const activate = str(fd, "active") === "1";
  const svc = await db.teacherService.findFirst({ where: { id: id.data, teacherId: teacher.id } });
  if (!svc) return { error: "Servicio no encontrado." };
  if (svc.active === activate) return { ok: activate ? "El servicio ya estaba activo." : "El servicio ya estaba inactivo." };
  await db.teacherService.update({ where: { id: svc.id }, data: { active: activate } });
  await audit(user.id, activate ? "teacher.service.activate" : "teacher.service.deactivate", "teacherService", svc.id, { title: svc.title });
  refresh(teacher.slug);
  return { ok: activate ? "Servicio activado." : "Servicio desactivado. Las clases ya reservadas se mantienen." };
}

// ───────────── Agenda ─────────────

export async function addAvailabilityAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const weekday = Number(str(fd, "weekday"));
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "Día inválido." };
  const start = parseMinutes(str(fd, "start"));
  const endRaw = str(fd, "end");
  const end = endRaw === "00:00" || endRaw === "24:00" ? 1440 : parseMinutes(endRaw);
  if (start === null || end === null) return { error: "Ingresá horarios válidos (HH:MM)." };
  if (start >= end) return { error: "La hora de inicio debe ser anterior a la de fin." };
  if (end - start < 30) return { error: "El rango debe durar al menos 30 minutos." };

  return db.$transaction(async (tx): Promise<FormState> => {
    await lockKey(tx, `teacher:${teacher.id}`);
    const sameDay = await tx.availability.findMany({ where: { teacherId: teacher.id, weekday } });
    const clash = sameDay.find((r) => r.startMinute < end && r.endMinute > start);
    if (clash) {
      return { error: `Se superpone con ${minutesToHHMM(clash.startMinute)}–${minutesToHHMM(clash.endMinute)} del ${WEEKDAYS[weekday].toLowerCase()}.` };
    }
    if (sameDay.length >= 12) return { error: "Máximo 12 rangos por día." };
    const row = await tx.availability.create({ data: { teacherId: teacher.id, weekday, startMinute: start, endMinute: end } });
    await audit(user.id, "teacher.availability.add", "availability", row.id, { weekday, start, end }, tx);
    refresh(teacher.slug);
    return { ok: `Agregado: ${WEEKDAYS[weekday]} ${minutesToHHMM(start)}–${minutesToHHMM(end)}.` };
  });
}

export async function deleteAvailabilityAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "id"));
  if (!id.success) return { error: "Rango inválido." };
  const res = await db.availability.deleteMany({ where: { id: id.data, teacherId: teacher.id } });
  if (res.count === 0) return { error: "Rango no encontrado." };
  await audit(user.id, "teacher.availability.delete", "availability", id.data);
  refresh(teacher.slug);
  return { ok: "Rango eliminado. Las clases ya reservadas no se modifican." };
}

export async function addExceptionAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const from = parseDateParts(str(fd, "date"));
  const to = str(fd, "dateTo") ? parseDateParts(str(fd, "dateTo")) : from;
  if (!from || !to) return { error: "Ingresá una fecha válida." };
  const fullDay = str(fd, "fullDay") === "on";
  const reason = str(fd, "reason").trim().slice(0, 200);

  // Con "Todo el día" el rango es continuo; con horario, se bloquea esa franja en cada día del rango.
  const ranges: { startAt: Date; endAt: Date }[] = [];
  if (fullDay) {
    ranges.push({ startAt: zonedToUtc(from.y, from.m, from.d, 0), endAt: zonedToUtc(to.y, to.m, to.d, 1440) });
  } else {
    const s = parseMinutes(str(fd, "start"));
    const eRaw = str(fd, "end");
    const e = eRaw === "00:00" || eRaw === "24:00" ? 1440 : parseMinutes(eRaw);
    if (s === null || e === null) return { error: "Indicá el horario a bloquear o marcá “Todo el día”." };
    if (s >= e) return { error: "La hora de inicio del bloqueo debe ser anterior a la de fin." };
    const first = Date.UTC(from.y, from.m - 1, from.d);
    const last = Date.UTC(to.y, to.m - 1, to.d);
    for (let t = first; t <= last && ranges.length <= 91; t += 86400_000) {
      const d = new Date(t);
      ranges.push({
        startAt: zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), s),
        endAt: zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), e),
      });
    }
  }
  if (ranges.length === 0 || ranges[0].startAt >= ranges[ranges.length - 1].endAt) return { error: "La fecha de inicio del bloqueo debe ser anterior a la de fin." };
  const startAt = ranges[0].startAt;
  const endAt = ranges[ranges.length - 1].endAt;
  if (endAt.getTime() - startAt.getTime() > 90 * 86400_000) return { error: "Podés bloquear como máximo 90 días seguidos." };
  const now = new Date();
  const future = ranges.filter((r) => r.endAt > now);
  if (future.length === 0) return { error: "El período a bloquear ya pasó." };

  await db.availabilityException.createMany({ data: future.map((r) => ({ teacherId: teacher.id, startAt: r.startAt, endAt: r.endAt, reason })) });
  await audit(user.id, "teacher.exception.add", "availabilityException", teacher.id, {
    startAt: startAt.toISOString(), endAt: endAt.toISOString(), days: future.length, fullDay, reason,
  });
  const conflicts = await db.booking.count({
    where: {
      teacherId: teacher.id,
      OR: [
        { status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
        { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } },
      ],
      AND: [{ OR: future.map((r) => ({ startAt: { lt: r.endAt }, endAt: { gt: r.startAt } })) }],
    },
  });
  refresh(teacher.slug);
  const what = future.length > 1 ? `${future.length} bloqueos guardados (uno por día)` : "Bloqueo guardado";
  return {
    ok:
      conflicts > 0
        ? `${what}. Atención: tenés ${conflicts} clase(s) ya reservada(s) en ese período; cancelalas desde “Mis clases” si no podés darlas.`
        : `${what}. No se ofrecerán horarios en ese período.`,
  };
}

export async function deleteExceptionAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "id"));
  if (!id.success) return { error: "Bloqueo inválido." };
  const res = await db.availabilityException.deleteMany({ where: { id: id.data, teacherId: teacher.id } });
  if (res.count === 0) return { error: "Bloqueo no encontrado." };
  await audit(user.id, "teacher.exception.delete", "availabilityException", id.data);
  refresh(teacher.slug);
  return { ok: "Bloqueo eliminado." };
}

const GROUP_MIN_LEAD_HOURS = 3;

const GROUP_REPEAT_OPTIONS = [1, 2, 4, 8, 12] as const;

export async function scheduleGroupClassAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  if (teacher.status !== "APPROVED") return { error: "Tu perfil debe estar aprobado para programar clases." };
  const serviceId = idSchema.safeParse(str(fd, "serviceId"));
  if (!serviceId.success) return { error: "Seleccioná un servicio grupal." };
  const date = parseDateParts(str(fd, "date"));
  const minutes = parseMinutes(str(fd, "time"));
  if (!date || minutes === null) return { error: "Ingresá fecha y hora válidas." };
  const weeks = Number(str(fd, "weeks") || "1");
  if (!GROUP_REPEAT_OPTIONS.includes(weeks as (typeof GROUP_REPEAT_OPTIONS)[number])) return { error: "Elegí cuántas semanas repetir la clase." };

  const service = await db.teacherService.findFirst({
    where: { id: serviceId.data, teacherId: teacher.id, modality: "GROUP", active: true },
  });
  if (!service) return { error: "Servicio grupal no encontrado o inactivo." };

  // Una fecha por semana, misma hora de Asunción (zonedToUtc resuelve cada día por separado)
  const occurrences = Array.from({ length: weeks }, (_, i) => {
    const day = new Date(Date.UTC(date.y, date.m - 1, date.d + i * 7));
    const startAt = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), minutes);
    return { startAt, endAt: new Date(startAt.getTime() + CLASS_MINUTES * 60000) };
  });
  const first = occurrences[0]!.startAt;
  if (first.getTime() < Date.now() + GROUP_MIN_LEAD_HOURS * 3600_000) {
    return { error: `Programá la clase con al menos ${GROUP_MIN_LEAD_HOURS} horas de anticipación (la inscripción cierra 2 horas antes).` };
  }
  if (occurrences.at(-1)!.startAt.getTime() > Date.now() + 120 * 86400_000) return { error: "Podés programar clases hasta 120 días hacia adelante." };

  try {
    const { created, skipped } = await db.$transaction(async (tx) => {
      await lockKey(tx, `teacher:${teacher.id}`);
      await expireStaleHolds(tx);
      const created: Date[] = [];
      const skipped: string[] = [];
      for (const { startAt, endAt } of occurrences) {
        // Respeta los 10 minutos de receso antes y después de cualquier otra clase
        const overlap = await tx.booking.findFirst({
          where: {
            teacherId: teacher.id,
            status: { in: [...ACTIVE_BOOKING] },
            startAt: { lt: new Date(endAt.getTime() + BREAK_MS) },
            endAt: { gt: new Date(startAt.getTime() - BREAK_MS) },
          },
          select: { title: true, startAt: true },
        });
        if (overlap) {
          skipped.push(`${fmtDateTime(startAt)}: se superpone con “${overlap.title}”`);
          continue;
        }
        const blocked = await tx.availabilityException.findFirst({
          where: { teacherId: teacher.id, startAt: { lt: endAt }, endAt: { gt: startAt } },
        });
        if (blocked) {
          skipped.push(`${fmtDateTime(startAt)}: está dentro de un bloqueo de tu agenda`);
          continue;
        }
        const b = await tx.booking.create({
          data: {
            teacherId: teacher.id,
            serviceId: service.id,
            modality: "GROUP",
            title: service.title,
            startAt,
            endAt,
            price: service.price,
            maxSeats: service.maxSeats,
            minSeats: service.minSeats,
            enrollmentClosesAt: new Date(startAt.getTime() - 2 * 3600_000),
            status: "CONFIRMED",
            slotKey: `${teacher.id}|${startAt.toISOString()}`,
            history: { create: { toStatus: "CONFIRMED", actorId: user.id, reason: "Clase grupal programada por el profesor" } },
          },
        });
        await audit(user.id, "teacher.group.schedule", "booking", b.id, { serviceId: service.id, startAt: startAt.toISOString(), price: service.price }, tx);
        created.push(startAt);
      }
      if (created.length === 0) throw new BookingError(skipped.length === 1 ? `No se pudo programar. ${skipped[0]}.` : `No se pudo programar ninguna fecha. ${skipped.join(" · ")}.`);
      return { created, skipped };
    });
    refresh(teacher.slug);
    const head =
      created.length === 1
        ? `Clase grupal programada para el ${fmtDateTime(created[0]!)}. La inscripción cierra 2 horas antes.`
        : `${created.length} clases grupales programadas (una por semana, desde el ${fmtDateTime(created[0]!)}). La inscripción de cada una cierra 2 horas antes.`;
    return skipped.length ? { ok: `${head} Se omitieron ${skipped.length}: ${skipped.join(" · ")}.` } : { ok: head };
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    if ((e as { code?: string }).code === "P2002") return { error: "Ya tenés una clase que empieza en ese mismo horario." };
    throw e;
  }
}

// ───────────── Clases ─────────────

export async function completeClassAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "bookingId"));
  if (!id.success) return { error: "Clase inválida." };
  const booking = await db.booking.findFirst({
    where: { id: id.data, teacherId: teacher.id },
    include: { attendees: { where: { status: "PAID" }, select: { studentId: true } } },
  });
  if (!booking) return { error: "Clase no encontrada." };
  if (!["CONFIRMED", "IN_PROGRESS"].includes(booking.status)) return { error: "La clase no puede finalizarse en su estado actual." };
  if (booking.startAt > new Date()) return { error: "Solo podés finalizar la clase después de su hora de inicio." };
  const paidIds = new Set(booking.attendees.map((a) => a.studentId));
  const attended = fd
    .getAll("attended")
    .filter((v): v is string => typeof v === "string")
    .filter((v) => paidIds.has(v));
  try {
    await completeBooking(booking.id, user.id, attended);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  refresh();
  return { ok: "Clase finalizada. Tu 80% quedó como saldo pendiente hasta que termine el período de seguridad." };
}

export async function cancelClassAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "bookingId"));
  if (!id.success) return { error: "Clase inválida." };
  const reason = str(fd, "reason").trim();
  if (reason.length < 5) return { error: "Contanos el motivo de la cancelación (mín. 5 caracteres)." };
  if (reason.length > 300) return { error: "El motivo admite hasta 300 caracteres." };
  const booking = await db.booking.findFirst({ where: { id: id.data, teacherId: teacher.id }, select: { id: true, status: true } });
  if (!booking) return { error: "Clase no encontrada." };
  if (!["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status)) return { error: "Esta clase ya no puede cancelarse." };
  try {
    await cancelBooking(booking.id, user.id, `Cancelada por el profesor: ${reason}`);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  refresh(teacher.slug);
  return { ok: "Clase cancelada. Si había pagos, se registró el reembolso a los alumnos." };
}

// ───────────── Billetera ─────────────

export async function requestWithdrawalAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  if (teacher.status === "SUSPENDED") return { error: "Tu cuenta de profesor está suspendida. Contactá a soporte." };
  const amount = parseGs(str(fd, "amount"));
  if (!Number.isSafeInteger(amount) || amount <= 0) return { error: "Ingresá un monto válido en guaraníes (sin decimales)." };
  const settings = await getSettings();
  if (amount < settings.minWithdrawal) return { error: `El retiro mínimo es ${gs(settings.minWithdrawal)}.` };

  const result = await db.$transaction(async (tx): Promise<FormState> => {
    await lockKey(tx, `wallet:${teacher.id}`);
    const bank = await tx.bankAccount.findUnique({ where: { teacherId: teacher.id } });
    if (!bank) return { error: "Cargá tu cuenta bancaria en “Mi perfil” antes de solicitar un retiro." };
    const balances = await teacherBalances(teacher.id, tx);
    if (amount > balances.available) return { error: `Tu saldo disponible es ${gs(balances.available)}. No podés retirar más que eso.` };
    const w = await tx.withdrawal.create({
      data: {
        teacherId: teacher.id,
        amount,
        status: "REQUESTED",
        bankSnapshot: {
          holderName: bank.holderName,
          holderDoc: bank.holderDoc,
          bank: bank.bank,
          accountType: bank.accountType,
          accountNumber: bank.accountNumber,
          alias: bank.alias,
          verifiedAt: bank.verifiedAt ? bank.verifiedAt.toISOString() : null,
        },
      },
    });
    await postJournal(
      tx,
      "WITHDRAWAL_REQUEST",
      [
        { account: "TEACHER_AVAILABLE", amount: -amount, teacherId: teacher.id },
        { account: "TEACHER_REQUESTED", amount, teacherId: teacher.id },
      ],
      { withdrawalId: w.id, createdById: user.id, memo: "Solicitud de retiro" },
    );
    const finance = await usersWithRoles(["SUPER_ADMIN", "FINANCE"], tx);
    for (const f of finance) {
      await notify(f.id, "Nueva solicitud de retiro", `${user.name} solicitó ${gs(amount)} a ${bank.bank}.`, "/panel/admin/retiros", tx);
    }
    await audit(user.id, "withdrawal.request", "withdrawal", w.id, { amount, bank: bank.bank, bankVerified: !!bank.verifiedAt }, tx);
    return { ok: `Solicitud de retiro por ${gs(amount)} enviada. Finanzas la revisará y te avisará cuando esté pagada.` };
  });
  refresh();
  return result;
}

export async function cancelWithdrawalAction(_: FormState, fd: FormData): Promise<FormState> {
  const { user, teacher } = await teacherContext();
  if (!teacher) return { error: "No encontramos tu perfil de profesor." };
  const id = idSchema.safeParse(str(fd, "id"));
  if (!id.success) return { error: "Retiro inválido." };

  const result = await db.$transaction(async (tx): Promise<FormState> => {
    await lockKey(tx, `wallet:${teacher.id}`);
    await lockKey(tx, `withdrawal:${id.data}`);
    const w = await tx.withdrawal.findFirst({ where: { id: id.data, teacherId: teacher.id } });
    if (!w) return { error: "Retiro no encontrado." };
    if (w.status !== "REQUESTED") return { error: "Solo podés cancelar retiros que aún no fueron revisados." };
    // Actualización condicional: si finanzas lo tomó en paralelo, no se cancela
    const upd = await tx.withdrawal.updateMany({
      where: { id: w.id, teacherId: teacher.id, status: "REQUESTED" },
      data: { status: "CANCELLED", reviewNote: "Cancelado por el profesor" },
    });
    if (upd.count === 0) return { error: "El retiro cambió de estado. Recargá la página." };
    await postJournal(
      tx,
      "WITHDRAWAL_CANCELLED",
      [
        { account: "TEACHER_REQUESTED", amount: -w.amount, teacherId: teacher.id },
        { account: "TEACHER_AVAILABLE", amount: w.amount, teacherId: teacher.id },
      ],
      { withdrawalId: w.id, createdById: user.id, memo: "Cancelado por el profesor" },
    );
    await audit(user.id, "withdrawal.cancel", "withdrawal", w.id, { amount: w.amount }, tx);
    return { ok: `Retiro cancelado. ${gs(w.amount)} volvieron a tu saldo disponible.` };
  });
  refresh();
  return result;
}
