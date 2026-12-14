"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Prisma, Role, TeacherStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser, type SessionUser } from "@/lib/auth";
import { audit, notify } from "@/lib/audit";
import { lockKey, postJournal, withdrawalDestinationVerified } from "@/lib/ledger";
import { BookingError, cancelBooking } from "@/lib/bookings";
import { DEFAULT_SETTINGS, type SettingKey } from "@/lib/settings";
import { gs, slugify } from "@/lib/format";
import { zonedParts, zonedToUtc } from "@/lib/time";
import type { FormState } from "@/components/form";

/*
 * Acciones del Panel de Administración.
 * Cada acción vuelve a validar sesión + rol en el backend (nunca se confía en la UI).
 */

type Check = (r: Role) => boolean;

class ActionError extends Error {}

/** Sesión admin + permiso fino. Devuelve el usuario o lanza ActionError. */
async function guard(check: Check): Promise<SessionUser> {
  const user = await requireUser(ADMIN_ROLES);
  if (!check(user.role)) throw new ActionError("No tenés permisos para realizar esta acción.");
  return user;
}

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): z.infer<T> {
  const r = schema.safeParse(Object.fromEntries(fd));
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Datos inválidos");
  return r.data;
}

/** Convierte errores esperados en mensajes; los inesperados se registran y se muestran genéricos. */
async function run(fn: () => Promise<string>): Promise<FormState> {
  try {
    return { ok: await fn() };
  } catch (e) {
    unstable_rethrow(e); // redirect() de requireUser debe propagarse
    if (e instanceof ActionError || e instanceof BookingError) return { error: e.message };
    console.error("[admin action]", e);
    return { error: "Ocurrió un error inesperado. Intentá de nuevo." };
  }
}

const uuid = z.string().uuid("Identificador inválido");
const reasonField = (min = 5) => z.string().trim().min(min, `Indicá un motivo (mínimo ${min} caracteres)`).max(1000);

// ───────────── Profesores (SUPER_ADMIN | MODERATOR) ─────────────

const TEACHER_TRANSITIONS: Record<"IN_REVIEW" | "APPROVED" | "REJECTED" | "NEEDS_UPDATE" | "SUSPENDED", TeacherStatus[]> = {
  IN_REVIEW: ["SUBMITTED"],
  APPROVED: ["SUBMITTED", "IN_REVIEW", "NEEDS_UPDATE", "REJECTED", "SUSPENDED"],
  REJECTED: ["SUBMITTED", "IN_REVIEW", "NEEDS_UPDATE"],
  NEEDS_UPDATE: ["SUBMITTED", "IN_REVIEW", "APPROVED"],
  SUSPENDED: ["SUBMITTED", "IN_REVIEW", "APPROVED", "NEEDS_UPDATE"],
};

const TEACHER_MSG: Record<keyof typeof TEACHER_TRANSITIONS, { title: string; body: string; ok: string }> = {
  IN_REVIEW: { title: "Tu perfil está en revisión", body: "Nuestro equipo está revisando tu perfil.", ok: "Perfil marcado en revisión." },
  APPROVED: { title: "¡Tu perfil fue aprobado!", body: "Ya aparecés en el marketplace y podés recibir reservas.", ok: "Profesor aprobado." },
  REJECTED: { title: "Tu perfil fue rechazado", body: "", ok: "Perfil rechazado." },
  NEEDS_UPDATE: { title: "Tu perfil necesita actualización", body: "", ok: "Se pidió actualización al profesor." },
  SUSPENDED: { title: "Tu perfil fue suspendido", body: "", ok: "Profesor suspendido." },
};

const teacherDecisionSchema = z
  .object({
    teacherId: uuid,
    decision: z.enum(["IN_REVIEW", "APPROVED", "REJECTED", "NEEDS_UPDATE", "SUSPENDED"]),
    note: z.string().trim().max(1000).optional().default(""),
  })
  .refine((v) => !["REJECTED", "NEEDS_UPDATE", "SUSPENDED"].includes(v.decision) || v.note.length >= 5, {
    message: "Indicá el motivo / qué debe actualizar (mínimo 5 caracteres)",
  });

export async function teacherDecisionAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageTeachers);
    const { teacherId, decision, note } = parse(teacherDecisionSchema, fd);
    const msg = TEACHER_MSG[decision];
    await db.$transaction(async (tx) => {
      await lockKey(tx, `teacher-profile:${teacherId}`);
      const t = await tx.teacherProfile.findUnique({ where: { id: teacherId } });
      if (!t) throw new ActionError("Profesor no encontrado");
      if (!TEACHER_TRANSITIONS[decision].includes(t.status)) {
        throw new ActionError(`No se puede pasar de "${t.status}" a "${decision}".`);
      }
      await tx.teacherProfile.update({
        where: { id: teacherId },
        data: {
          status: decision,
          reviewNote: decision === "APPROVED" || decision === "IN_REVIEW" ? null : note,
          ...(decision === "SUSPENDED" || decision === "REJECTED" ? { featured: false } : {}),
        },
      });
      await notify(t.userId, msg.title, note ? `${msg.body} ${note}`.trim() : msg.body, "/panel/profesor/perfil", tx);
      await audit(admin.id, `teacher.${decision.toLowerCase()}`, "teacher", teacherId, { from: t.status, to: decision, note }, tx);
    });
    revalidatePath("/panel/admin/profesores");
    revalidatePath("/panel/admin");
    return msg.ok;
  });
}

export async function toggleTeacherFeaturedAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageTeachers);
    const { teacherId } = parse(z.object({ teacherId: uuid }), fd);
    const t = await db.teacherProfile.findUnique({ where: { id: teacherId } });
    if (!t) throw new ActionError("Profesor no encontrado");
    if (!t.featured && t.status !== "APPROVED") throw new ActionError("Solo se pueden destacar profesores aprobados.");
    const featured = !t.featured;
    await db.teacherProfile.update({ where: { id: teacherId }, data: { featured } });
    await notify(
      t.userId,
      featured ? "¡Tu perfil ahora es destacado!" : "Tu perfil dejó de ser destacado",
      featured ? "Aparecés en la portada de AulaLive." : "",
      "/panel/profesor/perfil",
    );
    await audit(admin.id, featured ? "teacher.feature" : "teacher.unfeature", "teacher", teacherId, { featured });
    revalidatePath("/panel/admin/profesores");
    return featured ? "Profesor destacado." : "Se quitó el destacado.";
  });
}

// ───────────── Usuarios (SUPER_ADMIN) ─────────────

const ROLES = ["SUPER_ADMIN", "FINANCE", "MODERATOR", "TEACHER", "STUDENT"] as const;

export async function changeUserRoleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageUsers);
    const { userId, role } = parse(z.object({ userId: uuid, role: z.enum(ROLES, "Rol inválido") }), fd);
    if (userId === admin.id) throw new ActionError("No podés cambiar tu propio rol.");
    const activeBookings = await db.$transaction(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: userId }, include: { teacher: { select: { id: true } } } });
      if (!u) throw new ActionError("Usuario no encontrado");
      if (u.role === role) throw new ActionError("El usuario ya tiene ese rol.");
      await tx.user.update({ where: { id: userId }, data: { role } });
      // Deja de ser profesor: su perfil sale del marketplace (no puede recibir reservas que no podría dictar)
      let activeBookings = 0;
      if (u.role === "TEACHER" && role !== "TEACHER" && u.teacher) {
        await tx.teacherProfile.updateMany({
          where: { id: u.teacher.id, status: { not: "SUSPENDED" } },
          data: { status: "SUSPENDED", featured: false, reviewNote: "Perfil suspendido por cambio de rol" },
        });
        activeBookings = await tx.booking.count({
          where: { teacherId: u.teacher.id, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"] } },
        });
      }
      // Un profesor necesita perfil para operar su panel
      if (role === "TEACHER" && !u.teacher) {
        await tx.teacherProfile.create({
          data: { userId, slug: `${slugify(u.name) || "profesor"}-${Math.random().toString(36).slice(2, 6)}`, status: "DRAFT" },
        });
      }
      await notify(userId, "Tu rol fue actualizado", `Nuevo rol asignado por la administración.`, "/panel", tx);
      await audit(admin.id, "user.role_change", "user", userId, { from: u.role, to: role, teacherActiveBookings: activeBookings }, tx);
      return activeBookings;
    });
    revalidatePath("/panel/admin/usuarios");
    revalidatePath("/panel/admin/profesores");
    return activeBookings > 0
      ? `Rol actualizado. El perfil de profesor quedó suspendido; tiene ${activeBookings} reserva(s) activa(s): cancelalas desde Reservas si no podrá dictarlas.`
      : "Rol actualizado.";
  });
}

export async function setUserStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageUsers);
    const { userId, status, reason } = parse(
      z.object({ userId: uuid, status: z.enum(["ACTIVE", "SUSPENDED"]), reason: z.string().trim().max(500).optional().default("") }),
      fd,
    );
    if (userId === admin.id) throw new ActionError("No podés suspender ni reactivar tu propia cuenta.");
    await db.$transaction(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: userId } });
      if (!u) throw new ActionError("Usuario no encontrado");
      if (u.status === status) throw new ActionError("El usuario ya está en ese estado.");
      await tx.user.update({ where: { id: userId }, data: { status } });
      let revoked = 0;
      if (status === "SUSPENDED") {
        // Cierra todas las sesiones activas del usuario
        const r = await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
        revoked = r.count;
      } else {
        await notify(userId, "Tu cuenta fue reactivada", "Ya podés volver a ingresar a AulaLive.", "/panel", tx);
      }
      await audit(admin.id, status === "SUSPENDED" ? "user.suspend" : "user.reactivate", "user", userId, { from: u.status, to: status, reason, revokedSessions: revoked }, tx);
    });
    revalidatePath("/panel/admin/usuarios");
    return status === "SUSPENDED" ? "Usuario suspendido y sesiones revocadas." : "Usuario reactivado.";
  });
}

// ───────────── Reservas (SUPER_ADMIN | FINANCE: implica reembolso) ─────────────

export async function adminCancelBookingAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const { bookingId, reason } = parse(z.object({ bookingId: uuid, reason: reasonField() }), fd);
    // cancelBooking: bloqueo por reserva, re-verifica estado, asiento REFUND, notifica y audita (booking.cancel con actorId)
    await cancelBooking(bookingId, admin.id, `[Admin] ${reason}`);
    revalidatePath("/panel/admin/reservas");
    revalidatePath("/panel/admin/pagos");
    revalidatePath("/panel/admin");
    return "Reserva cancelada. Si había pagos, se registró el reembolso.";
  });
}

// ───────────── Retiros (SUPER_ADMIN | FINANCE) ─────────────

type Tx = Prisma.TransactionClient;

async function loadWithdrawalLocked(tx: Tx, id: string) {
  // Mismo orden de bloqueo que el profesor (billetera → retiro) para evitar carreras y bloqueos mutuos
  const owner = await tx.withdrawal.findUnique({ where: { id }, select: { teacherId: true } });
  if (!owner) throw new ActionError("Retiro no encontrado");
  await lockKey(tx, `wallet:${owner.teacherId}`);
  await lockKey(tx, `withdrawal:${id}`);
  const w = await tx.withdrawal.findUnique({ where: { id }, include: { teacher: { select: { id: true, userId: true } } } });
  if (!w) throw new ActionError("Retiro no encontrado");
  return w;
}

async function requestedBalance(tx: Tx, teacherId: string) {
  const r = await tx.ledgerEntry.aggregate({ where: { teacherId, account: "TEACHER_REQUESTED" }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

function revalidateWithdrawals() {
  revalidatePath("/panel/admin/retiros");
  revalidatePath("/panel/admin/pagos");
  revalidatePath("/panel/admin");
}

export async function withdrawalReviewAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const { withdrawalId } = parse(z.object({ withdrawalId: uuid }), fd);
    await db.$transaction(async (tx) => {
      const w = await loadWithdrawalLocked(tx, withdrawalId);
      if (w.status !== "REQUESTED") throw new ActionError("Solo se pueden revisar retiros en estado Solicitado.");
      await tx.withdrawal.update({ where: { id: w.id }, data: { status: "IN_REVIEW" } });
      await notify(w.teacher.userId, "Retiro en revisión", `Tu solicitud de ${gs(w.amount)} está siendo revisada.`, "/panel/profesor/billetera", tx);
      await audit(admin.id, "withdrawal.in_review", "withdrawal", w.id, { amount: w.amount }, tx);
    });
    revalidateWithdrawals();
    return "Retiro marcado en revisión.";
  });
}

export async function withdrawalApproveAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const { withdrawalId } = parse(z.object({ withdrawalId: uuid }), fd);
    await db.$transaction(async (tx) => {
      const w = await loadWithdrawalLocked(tx, withdrawalId);
      if (w.status !== "REQUESTED" && w.status !== "IN_REVIEW") throw new ActionError("Este retiro ya no puede aprobarse.");
      if ((await requestedBalance(tx, w.teacherId)) < w.amount) {
        throw new ActionError("El saldo reservado del profesor no cubre este retiro. Revisá el libro contable.");
      }
      const bank = await tx.bankAccount.findUnique({ where: { teacherId: w.teacherId } });
      if (!withdrawalDestinationVerified(w.bankSnapshot, bank)) {
        throw new ActionError("La cuenta bancaria destino no está verificada. Verificala antes de aprobar (o rechazá el retiro si los datos no coinciden).");
      }
      await tx.withdrawal.update({ where: { id: w.id }, data: { status: "APPROVED", approvedById: admin.id, approvedAt: new Date() } });
      await notify(w.teacher.userId, "Retiro aprobado", `Tu retiro de ${gs(w.amount)} fue aprobado. Pronto se registrará la transferencia.`, "/panel/profesor/billetera", tx);
      await audit(admin.id, "withdrawal.approve", "withdrawal", w.id, { amount: w.amount, approvedBy: admin.email }, tx);
    });
    revalidateWithdrawals();
    return "Retiro aprobado.";
  });
}

export async function withdrawalRejectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const { withdrawalId, reason } = parse(z.object({ withdrawalId: uuid, reason: reasonField() }), fd);
    await db.$transaction(async (tx) => {
      const w = await loadWithdrawalLocked(tx, withdrawalId);
      if (!["REQUESTED", "IN_REVIEW", "APPROVED"].includes(w.status)) throw new ActionError("Este retiro ya no puede rechazarse.");
      const x = w.amount;
      if ((await requestedBalance(tx, w.teacherId)) < x) {
        throw new ActionError("El saldo reservado del profesor no coincide con el retiro. Revisá el libro contable.");
      }
      await tx.withdrawal.update({ where: { id: w.id }, data: { status: "REJECTED", reviewNote: reason } });
      // Devuelve el importe reservado al saldo disponible del profesor
      await postJournal(
        tx,
        "WITHDRAWAL_REJECTED",
        [
          { account: "TEACHER_REQUESTED", amount: -x, teacherId: w.teacherId },
          { account: "TEACHER_AVAILABLE", amount: x, teacherId: w.teacherId },
        ],
        { withdrawalId: w.id, createdById: admin.id, memo: `Retiro rechazado: ${reason}` },
      );
      await notify(w.teacher.userId, "Retiro rechazado", `Tu retiro de ${gs(x)} fue rechazado: ${reason}. El importe volvió a tu saldo disponible.`, "/panel/profesor/billetera", tx);
      await audit(admin.id, "withdrawal.reject", "withdrawal", w.id, { amount: x, reason, from: w.status }, tx);
    });
    revalidateWithdrawals();
    return "Retiro rechazado y saldo devuelto al profesor.";
  });
}

const paySchema = z.object({
  withdrawalId: uuid,
  transferBank: z.string().trim().min(2, "Indicá el banco de la transferencia").max(120),
  transferRef: z.string().trim().min(3, "Indicá el número/referencia de la transferencia").max(120),
  transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indicá la fecha de la transferencia"),
  receiptNote: z.string().trim().min(3, "Describí el comprobante (número, observaciones)").max(1000),
});

export async function withdrawalPayAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const data = parse(paySchema, fd);
    const [y, m, d] = data.transferDate.split("-").map(Number);
    const transferDate = zonedToUtc(y, m, d, 12 * 60); // mediodía de Asunción: evita corrimientos de día
    if (Number.isNaN(transferDate.getTime())) throw new ActionError("Fecha de transferencia inválida");
    const today = zonedParts(new Date());
    if (transferDate > zonedToUtc(today.year, today.month, today.day, 23 * 60 + 59)) {
      throw new ActionError("La fecha de transferencia no puede ser futura.");
    }
    await db.$transaction(async (tx) => {
      const w = await loadWithdrawalLocked(tx, data.withdrawalId);
      if (w.status !== "APPROVED") throw new ActionError("Solo se puede registrar la transferencia de un retiro aprobado.");
      // Separación de funciones: quien aprueba no registra el pago (Super Admin puede hacerlo; queda auditado)
      const sodOverride = w.approvedById === admin.id;
      if (sodOverride && admin.role !== "SUPER_ADMIN") {
        throw new ActionError("Aprobaste este retiro: otra persona de Finanzas (o un Super Admin) debe registrar la transferencia.");
      }
      const x = w.amount;
      if ((await requestedBalance(tx, w.teacherId)) < x) {
        throw new ActionError("El saldo reservado del profesor no cubre este retiro. Revisá el libro contable.");
      }
      await tx.withdrawal.update({
        where: { id: w.id },
        data: {
          status: "PAID",
          transferBank: data.transferBank,
          transferRef: data.transferRef,
          transferDate,
          receiptNote: data.receiptNote,
          paidById: admin.id,
          paidAt: new Date(),
        },
      });
      await postJournal(
        tx,
        "WITHDRAWAL_PAID",
        [
          { account: "TEACHER_REQUESTED", amount: -x, teacherId: w.teacherId },
          { account: "EXTERNAL", amount: x },
        ],
        { withdrawalId: w.id, createdById: admin.id, memo: `Transferencia ${data.transferBank} ${data.transferRef}` },
      );
      await notify(
        w.teacher.userId,
        "¡Retiro pagado!",
        `Transferimos ${gs(x)} (${data.transferBank}, ref. ${data.transferRef}).`,
        "/panel/profesor/billetera",
        tx,
      );
      await audit(
        admin.id,
        "withdrawal.paid",
        "withdrawal",
        w.id,
        {
          amount: x,
          transferBank: data.transferBank,
          transferRef: data.transferRef,
          transferDate: data.transferDate,
          receiptNote: data.receiptNote,
          approvedById: w.approvedById,
          paidBy: admin.email,
          ...(sodOverride ? { separationOfDutiesOverride: true, overrideRole: admin.role } : {}),
        },
        tx,
      );
      if (sodOverride) {
        await audit(admin.id, "withdrawal.sod_override", "withdrawal", w.id, { amount: x, reason: "Aprobó y registró el pago el mismo Super Admin" }, tx);
      }
    });
    revalidateWithdrawals();
    return "Transferencia registrada. Retiro marcado como pagado.";
  });
}

// ───────────── Cuentas bancarias (SUPER_ADMIN | FINANCE) ─────────────

const verifyBankSchema = z.object({
  teacherId: uuid,
  // Número de cuenta que Finanzas vio en pantalla: si el profesor lo cambió mientras tanto, no se verifica
  accountNumber: z.string().trim().min(1).max(40),
});

export async function verifyBankAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageFinance);
    const { teacherId, accountNumber } = parse(verifyBankSchema, fd);
    await db.$transaction(async (tx) => {
      // Mismo bloqueo que el profesor al editar su cuenta bancaria
      await lockKey(tx, `wallet:${teacherId}`);
      const bank = await tx.bankAccount.findUnique({ where: { teacherId }, include: { teacher: { select: { userId: true } } } });
      if (!bank) throw new ActionError("El profesor no cargó una cuenta bancaria.");
      if (bank.accountNumber !== accountNumber) throw new ActionError("Los datos bancarios cambiaron. Recargá la página y revisalos de nuevo.");
      if (bank.verifiedAt) throw new ActionError("La cuenta ya está verificada.");
      await tx.bankAccount.update({ where: { id: bank.id }, data: { verifiedAt: new Date() } });
      await notify(bank.teacher.userId, "Cuenta bancaria verificada", `Finanzas verificó tu cuenta en ${bank.bank}.`, "/panel/profesor/perfil#banco", tx);
      await audit(
        admin.id,
        "bank.verify",
        "bankAccount",
        bank.id,
        { teacherId, bank: bank.bank, accountNumber: `****${bank.accountNumber.slice(-4)}`, holderDoc: bank.holderDoc },
        tx,
      );
    });
    revalidateWithdrawals();
    revalidatePath("/panel/admin/profesores");
    return "Cuenta bancaria verificada.";
  });
}

// ───────────── Materias (SUPER_ADMIN | MODERATOR) ─────────────

const SUBJECT_ICONS = [
  "calculator", "atom", "flask", "globe", "code", "music", "palette", "sigma", "dna", "landmark", "pen", "book",
  "brain", "heart", "heart-handshake", "house", "scale", "gavel", "baby", "briefcase", "rocket", "trending", "building",
  "chef", "cake", "sandwich", "sparkles", "brush",
] as const;

const subjectSchema = z.object({
  id: z.union([uuid, z.literal("")]).optional(),
  name: z.string().trim().min(2, "Ingresá el nombre").max(80),
  slug: z
    .string()
    .trim()
    .max(80)
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "El slug solo admite minúsculas, números y guiones")
    .optional()
    .default(""),
  category: z.string().trim().min(2, "Ingresá la categoría").max(60),
  description: z.string().trim().max(500).optional().default(""),
  icon: z.enum(SUBJECT_ICONS, "Ícono inválido"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
  sortOrder: z.coerce.number().int("Orden inválido").min(0).max(9999),
  active: z.string().optional(),
});

async function uniqueSubjectSlug(base: string, exceptId?: string) {
  const root = base || "materia";
  let slug = root;
  for (let i = 2; ; i++) {
    const clash = await db.subject.findUnique({ where: { slug } });
    if (!clash || clash.id === exceptId) return slug;
    slug = `${root}-${i}`;
  }
}

export async function saveSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageTeachers);
    const v = parse(subjectSchema, fd);
    const data = {
      name: v.name,
      category: v.category,
      description: v.description,
      icon: v.icon,
      color: v.color.toLowerCase(),
      sortOrder: v.sortOrder,
      active: v.active === "on" || v.active === "true",
    };
    if (v.id) {
      const existing = await db.subject.findUnique({ where: { id: v.id } });
      if (!existing) throw new ActionError("Materia no encontrada");
      const slug = v.slug ? await uniqueSubjectSlug(v.slug, v.id) : existing.slug;
      await db.subject.update({ where: { id: v.id }, data: { ...data, slug } });
      await audit(admin.id, "subject.update", "subject", v.id, { ...data, slug });
    } else {
      const slug = await uniqueSubjectSlug(slugify(v.name));
      const s = await db.subject.create({ data: { ...data, slug } });
      await audit(admin.id, "subject.create", "subject", s.id, { ...data, slug });
    }
    revalidatePath("/panel/admin/materias");
    revalidatePath("/", "layout");
    return v.id ? "Materia actualizada." : "Materia creada.";
  });
}

export async function toggleSubjectActiveAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageTeachers);
    const { subjectId } = parse(z.object({ subjectId: uuid }), fd);
    const s = await db.subject.findUnique({ where: { id: subjectId } });
    if (!s) throw new ActionError("Materia no encontrada");
    await db.subject.update({ where: { id: subjectId }, data: { active: !s.active } });
    await audit(admin.id, s.active ? "subject.deactivate" : "subject.activate", "subject", subjectId, { active: !s.active });
    revalidatePath("/panel/admin/materias");
    revalidatePath("/", "layout");
    return s.active ? "Materia desactivada." : "Materia activada.";
  });
}

export async function deleteSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageTeachers);
    const { subjectId } = parse(z.object({ subjectId: uuid }), fd);
    const s = await db.subject.findUnique({ where: { id: subjectId }, include: { _count: { select: { services: true } } } });
    if (!s) throw new ActionError("Materia no encontrada");
    if (s._count.services > 0) throw new ActionError(`Tiene ${s._count.services} servicio(s) asociados: desactivala en lugar de eliminarla.`);
    await db.subject.delete({ where: { id: subjectId } });
    await audit(admin.id, "subject.delete", "subject", subjectId, { name: s.name, slug: s.slug });
    revalidatePath("/panel/admin/materias");
    revalidatePath("/", "layout");
    return "Materia eliminada.";
  });
}

// ───────────── Configuración (SUPER_ADMIN) ─────────────

const SETTING_RANGES: Record<SettingKey, [number, number]> = {
  commissionPct: [0, 50],
  minWithdrawal: [10_000, 50_000_000],
  holdMinutes: [5, 60],
  releaseHours: [0, 720],
  classroomEarlyMinutes: [0, 120],
  processorFeePct: [0, 20],
};

export async function updateSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await guard(can.manageSettings);
    const keys = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
    const values = {} as Record<SettingKey, number>;
    for (const k of keys) {
      const raw = String(fd.get(k) ?? "").trim().replace(/\./g, "");
      const [min, max] = SETTING_RANGES[k];
      if (!/^\d+$/.test(raw)) throw new ActionError(`"${k}" debe ser un número entero`);
      const n = Number(raw);
      if (n < min || n > max) throw new ActionError(`"${k}" debe estar entre ${min.toLocaleString("es-PY")} y ${max.toLocaleString("es-PY")}`);
      values[k] = n;
    }
    const before = await db.setting.findMany();
    const changes: Record<string, { from: string; to: string }> = {};
    await db.$transaction(async (tx) => {
      for (const k of keys) {
        const prev = before.find((r) => r.key === k)?.value ?? DEFAULT_SETTINGS[k];
        const next = String(values[k]);
        if (prev !== next) changes[k] = { from: prev, to: next };
        await tx.setting.upsert({ where: { key: k }, update: { value: next }, create: { key: k, value: next } });
      }
      await audit(admin.id, "settings.update", "setting", null, changes, tx);
    });
    revalidatePath("/panel/admin/configuracion");
    revalidatePath("/", "layout");
    const n = Object.keys(changes).length;
    return n ? `Configuración guardada (${n} cambio${n === 1 ? "" : "s"}).` : "Sin cambios.";
  });
}
