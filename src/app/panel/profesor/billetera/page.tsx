import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, CheckCircle2, Clock, Hourglass, Info, Landmark, Lock, Send, Wallet } from "lucide-react";
import type { LedgerAccount } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { JOURNAL_LABEL, releaseDueFunds, teacherBalances } from "@/lib/ledger";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtDateTime, gs } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { cancelWithdrawalAction, requestWithdrawalAction } from "@/app/actions/teacher";

const ACCOUNT_LABEL: Partial<Record<LedgerAccount, string>> = {
  TEACHER_PENDING: "Pendiente",
  TEACHER_HELD: "Retenido",
  TEACHER_AVAILABLE: "Disponible",
  TEACHER_REQUESTED: "En retiro",
};

const ACCOUNT_TONE: Partial<Record<LedgerAccount, "amber" | "red" | "green" | "violet">> = {
  TEACHER_PENDING: "amber",
  TEACHER_HELD: "red",
  TEACHER_AVAILABLE: "green",
  TEACHER_REQUESTED: "violet",
};

export default async function TeacherWalletPage() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id }, include: { bankAccount: true } });
  if (!teacher) return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte." />;

  // Primero liberar fondos cuyo período de seguridad venció
  await releaseDueFunds(teacher.id);

  const [balances, settings, withdrawals, entries] = await Promise.all([
    teacherBalances(teacher.id),
    getSettings(),
    db.withdrawal.findMany({ where: { teacherId: teacher.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.ledgerEntry.findMany({
      where: { teacherId: teacher.id },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 80,
      include: { booking: { select: { title: true } } },
    }),
  ]);
  const bank = teacher.bankAccount;
  const canWithdraw = !!bank && balances.available >= settings.minWithdrawal && teacher.status !== "SUSPENDED";
  const releaseHours = settings.releaseHours;

  return (
    <div className="space-y-6">
      <PageHeader title="Mis ganancias" subtitle={`Recibís el ${100 - settings.commissionPct}% de cada clase completada. Todos los importes en guaraníes.`} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard tone="solid" label="Disponible" value={gs(balances.available)} hint="Listo para retirar" icon={<Wallet className="h-5 w-5" />} />
        <StatCard tone="amber" label="Pendiente" value={gs(balances.pending)} hint={`Se libera ${releaseHours} h después de la clase`} icon={<Hourglass className="h-5 w-5" />} />
        <StatCard tone="violet" label="Retenido" value={gs(balances.held)} hint="Por reclamos en revisión" icon={<Lock className="h-5 w-5" />} />
        <StatCard tone="blue" label="En retiro" value={gs(balances.requested)} hint="Solicitudes en proceso" icon={<Send className="h-5 w-5" />} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Solicitar retiro */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-navy-900"><Banknote className="h-5 w-5 text-brand-600" /> Solicitar retiro</h2>
          <div className="mb-4 rounded-2xl bg-slate-50 p-4 text-sm">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><Landmark className="h-4 w-4" /> Cuenta de destino</p>
            {bank ? (
              <div className="mt-2">
                <p className="font-semibold text-navy-900">{bank.bank} · {bank.accountType}</p>
                <p className="text-slate-600">{bank.holderName} · Cuenta ****{bank.accountNumber.slice(-4)}</p>
                {bank.alias && <p className="text-slate-600">Alias: {bank.alias}</p>}
                <div className="mt-2 flex items-center justify-between gap-2">
                  {bank.verifiedAt ? <Badge tone="green">Verificada</Badge> : <Badge tone="amber">Pendiente de verificación</Badge>}
                  <Link href="/panel/profesor/perfil#banco" className="text-xs font-semibold text-brand-600 hover:underline">Modificar</Link>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-slate-500">
                Necesitás cargar una cuenta bancaria para retirar. <Link href="/panel/profesor/perfil#banco" className="font-semibold text-brand-600 hover:underline">Cargar cuenta</Link>
              </p>
            )}
          </div>
          <ActionForm action={requestWithdrawalAction} className="space-y-3">
            <div>
              <label className="label" htmlFor="amount">Monto a retirar (Gs.)</label>
              <input
                id="amount"
                name="amount"
                className="input text-lg font-semibold"
                inputMode="numeric"
                required
                disabled={!canWithdraw}
                defaultValue={canWithdraw ? String(balances.available) : ""}
                placeholder={String(settings.minWithdrawal)}
              />
              <p className="mt-1 text-xs text-slate-500">
                Mínimo {gs(settings.minWithdrawal)} · Máximo {gs(balances.available)} (tu saldo disponible)
              </p>
            </div>
            <SubmitButton className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50" pendingText="Enviando solicitud…" disabled={!canWithdraw}>
              <Send className="h-4 w-4" /> Solicitar retiro
            </SubmitButton>
            {!canWithdraw && (
              <p className="text-center text-xs text-slate-500">
                {!bank
                  ? "Cargá tu cuenta bancaria para habilitar los retiros."
                  : teacher.status === "SUSPENDED"
                    ? "Tu cuenta está suspendida."
                    : `Necesitás al menos ${gs(settings.minWithdrawal)} disponibles.`}
              </p>
            )}
          </ActionForm>
          <p className="mt-4 text-center text-xs text-slate-500">
            Total retirado a la fecha: <span className="font-semibold text-navy-900">{gs(balances.paidOut)}</span>
          </p>
        </section>

        {/* Leyenda */}
        <section className="card p-5 sm:p-6 xl:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-navy-900"><Info className="h-5 w-5 text-brand-600" /> ¿Cómo funciona tu saldo?</h2>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <LegendItem tone="bg-amber-100 text-amber-700" icon={<Hourglass className="h-4 w-4" />} title="Pendiente">
              Clase completada en período de seguridad ({releaseHours} h). Pasado ese plazo, sin reclamos, se libera automáticamente.
            </LegendItem>
            <LegendItem tone="bg-emerald-100 text-emerald-700" icon={<CheckCircle2 className="h-4 w-4" />} title="Disponible">
              Saldo liberado que podés solicitar retirar a tu cuenta bancaria.
            </LegendItem>
            <LegendItem tone="bg-rose-100 text-rose-700" icon={<Lock className="h-4 w-4" />} title="Retenido">
              Monto congelado por un reclamo o disputa de un alumno hasta que se resuelva.
            </LegendItem>
            <LegendItem tone="bg-brand-100 text-brand-700" icon={<Send className="h-4 w-4" />} title="En retiro">
              Reservado por una solicitud de retiro. Finanzas la revisa, transfiere y te envía el comprobante.
            </LegendItem>
          </ol>
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Los saldos pendientes y retenidos nunca pueden retirarse. Podés cancelar una solicitud mientras siga en estado “Solicitado”: el monto vuelve a tu saldo disponible.
          </p>
        </section>
      </div>

      {/* Historial de retiros */}
      <section className="card overflow-hidden">
        <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 text-lg font-bold text-navy-900"><Clock className="h-5 w-5 text-brand-600" /> Historial de retiros</h2>
        {withdrawals.length === 0 ? (
          <div className="p-5"><EmptyState title="Todavía no solicitaste retiros" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table min-w-[720px]">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="text-right">Monto</th>
                  <th>Destino</th>
                  <th>Estado</th>
                  <th>Transferencia</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => {
                  const snap = (w.bankSnapshot ?? {}) as { bank?: string; accountNumber?: string };
                  return (
                    <tr key={w.id}>
                      <td className="whitespace-nowrap">{fmtDateTime(w.createdAt)}</td>
                      <td className="whitespace-nowrap text-right font-semibold text-navy-900">{gs(w.amount)}</td>
                      <td className="text-slate-600">
                        {snap.bank ?? "—"}
                        {snap.accountNumber && <span className="text-xs text-slate-400"> · ****{String(snap.accountNumber).slice(-4)}</span>}
                      </td>
                      <td>
                        <StatusBadge status={w.status} />
                        {w.reviewNote && w.status !== "PAID" && <p className="mt-1 max-w-[220px] text-xs text-slate-500">{w.reviewNote}</p>}
                      </td>
                      <td className="text-xs text-slate-600">
                        {w.status === "PAID" ? (
                          <>
                            <p className="font-semibold text-navy-900">{w.transferRef ?? "—"}</p>
                            <p>{w.transferDate ? fmtDate(w.transferDate) : ""}{w.transferBank ? ` · ${w.transferBank}` : ""}</p>
                            {w.receiptNote && <p className="text-slate-400">{w.receiptNote}</p>}
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="text-right">
                        {w.status === "REQUESTED" && (
                          <ActionForm action={cancelWithdrawalAction}>
                            <input type="hidden" name="id" value={w.id} />
                            <SubmitButton className="btn btn-ghost btn-sm text-rose-600" pendingText="Cancelando…">Cancelar</SubmitButton>
                          </ActionForm>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Movimientos */}
      <section className="card overflow-hidden">
        <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 text-lg font-bold text-navy-900"><Wallet className="h-5 w-5 text-brand-600" /> Movimientos</h2>
        {entries.length === 0 ? (
          <div className="p-5"><EmptyState title="Sin movimientos todavía" text="Cuando completes tu primera clase verás acá cada movimiento de tu saldo." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table min-w-[720px]">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th>Detalle</th>
                  <th>Saldo afectado</th>
                  <th className="text-right">Importe</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-slate-600">{fmtDateTime(e.createdAt)}</td>
                    <td className="font-medium text-navy-900">{JOURNAL_LABEL[e.journalType] ?? e.journalType}</td>
                    <td className="max-w-[280px] truncate text-slate-500">{e.booking?.title || e.memo || "—"}</td>
                    <td>
                      <Badge tone={ACCOUNT_TONE[e.account] ?? "gray"}>{ACCOUNT_LABEL[e.account] ?? e.account}</Badge>
                    </td>
                    <td className={`whitespace-nowrap text-right font-semibold ${e.amount >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      <span className="inline-flex items-center gap-1">
                        {e.amount >= 0 ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                        {e.amount >= 0 ? "+" : "−"}{gs(Math.abs(e.amount))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function LegendItem({ tone, icon, title, children }: { tone: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl border border-slate-100 p-3">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      <div>
        <p className="text-sm font-semibold text-navy-900">{title}</p>
        <p className="text-xs text-slate-600">{children}</p>
      </div>
    </li>
  );
}
