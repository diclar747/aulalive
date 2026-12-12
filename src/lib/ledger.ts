import "server-only";
import { randomUUID } from "crypto";
import type { LedgerAccount, Prisma } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient;

type Line = { account: LedgerAccount; amount: number; teacherId?: string | null };

/**
 * Registra un asiento balanceado (suma 0) en el libro inmutable.
 * Los saldos nunca se editan: se calculan sumando movimientos.
 */
export async function postJournal(
  tx: Tx,
  journalType: string,
  lines: Line[],
  ref: { bookingId?: string; paymentOrderId?: string; withdrawalId?: string; createdById?: string | null; memo?: string } = {},
) {
  if (lines.some((l) => !Number.isInteger(l.amount))) throw new Error("Importes PYG deben ser enteros");
  const sum = lines.reduce((a, l) => a + l.amount, 0);
  if (sum !== 0) throw new Error(`Asiento desbalanceado (${journalType}): ${sum}`);
  const journalId = randomUUID();
  await tx.ledgerEntry.createMany({
    data: lines
      .filter((l) => l.amount !== 0)
      .map((l) => ({
        journalId,
        journalType,
        account: l.account,
        teacherId: l.teacherId ?? null,
        amount: l.amount,
        bookingId: ref.bookingId ?? null,
        paymentOrderId: ref.paymentOrderId ?? null,
        withdrawalId: ref.withdrawalId ?? null,
        createdById: ref.createdById ?? null,
        memo: ref.memo ?? "",
      })),
  });
  return journalId;
}

/** División 80/20. La comisión se redondea a entero; el profesor recibe el resto exacto. */
export function splitAmount(gross: number, commissionPct: number) {
  const commission = Math.round((gross * commissionPct) / 100);
  return { commission, teacher: gross - commission };
}

export type TeacherBalances = { pending: number; held: number; available: number; requested: number; paidOut: number };

export async function teacherBalances(teacherId: string, tx: Tx = db): Promise<TeacherBalances> {
  const rows = await tx.ledgerEntry.groupBy({
    by: ["account"],
    where: { teacherId },
    _sum: { amount: true },
  });
  const get = (a: LedgerAccount) => rows.find((r) => r.account === a)?._sum.amount ?? 0;
  const paidOut = await tx.ledgerEntry.aggregate({
    where: { teacherId, journalType: "WITHDRAWAL_PAID", account: "TEACHER_REQUESTED" },
    _sum: { amount: true },
  });
  return {
    pending: get("TEACHER_PENDING"),
    held: get("TEACHER_HELD"),
    available: get("TEACHER_AVAILABLE"),
    requested: get("TEACHER_REQUESTED"),
    paidOut: Math.abs(paidOut._sum.amount ?? 0),
  };
}

/** Bloqueo transaccional por clave (evita condiciones de carrera: retiros, reservas, webhooks). */
export async function lockKey(tx: Tx, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

/** Libera los saldos cuyo período de seguridad venció (pendiente → disponible). */
export async function releaseDueFunds(teacherId?: string) {
  const due = await db.booking.findMany({
    where: {
      status: "COMPLETED",
      fundsReleasedAt: null,
      releaseAt: { lte: new Date() },
      ...(teacherId ? { teacherId } : {}),
    },
    select: { id: true },
    take: 200,
  });
  for (const b of due) {
    await db.$transaction(async (tx) => {
      await lockKey(tx, `booking:${b.id}`);
      const booking = await tx.booking.findUnique({ where: { id: b.id } });
      if (!booking || booking.fundsReleasedAt || booking.status !== "COMPLETED") return;
      const pending = await tx.ledgerEntry.aggregate({
        where: { bookingId: b.id, account: "TEACHER_PENDING" },
        _sum: { amount: true },
      });
      const amount = pending._sum.amount ?? 0;
      if (amount > 0) {
        await postJournal(
          tx,
          "RELEASE",
          [
            { account: "TEACHER_PENDING", amount: -amount, teacherId: booking.teacherId },
            { account: "TEACHER_AVAILABLE", amount, teacherId: booking.teacherId },
          ],
          { bookingId: b.id, memo: "Liberación de saldo tras período de seguridad" },
        );
      }
      await tx.booking.update({ where: { id: b.id }, data: { fundsReleasedAt: new Date() } });
    });
  }
}

type BankLike = { holderDoc: string; bank: string; accountNumber: string; verifiedAt: Date | null };

/**
 * ¿La cuenta destino de un retiro (foto tomada al solicitarlo) está verificada por Finanzas?
 * Vale si la foto ya registraba la verificación, o si la cuenta actual está verificada y es la misma.
 */
export function withdrawalDestinationVerified(snapshot: Prisma.JsonValue, current: BankLike | null): boolean {
  const o = (snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) ? snapshot : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  if (s("verifiedAt")) return true;
  if (!current?.verifiedAt) return false;
  return (
    s("accountNumber") === current.accountNumber &&
    s("bank") === current.bank &&
    (!s("holderDoc") || s("holderDoc") === current.holderDoc)
  );
}

export const JOURNAL_LABEL: Record<string, string> = {
  PAYMENT: "Pago recibido",
  CLASS_SETTLEMENT: "Clase completada (80/20)",
  RELEASE: "Saldo liberado",
  WITHDRAWAL_REQUEST: "Solicitud de retiro",
  WITHDRAWAL_PAID: "Retiro pagado",
  WITHDRAWAL_REJECTED: "Retiro rechazado",
  WITHDRAWAL_CANCELLED: "Retiro cancelado por el profesor",
  REFUND: "Reembolso",
};
