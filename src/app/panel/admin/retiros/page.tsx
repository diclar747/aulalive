import Link from "next/link";
import type { ReactNode } from "react";
import type { Prisma, WithdrawalStatus } from "@prisma/client";
import { ArrowRight, Banknote, CheckCircle2, Eye, FileCheck2, Landmark, Paperclip, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { releaseDueFunds, teacherBalances, withdrawalDestinationVerified, type TeacherBalances } from "@/lib/ledger";
import { fmtDate, fmtDateTime, gs } from "@/lib/format";
import { zonedParts } from "@/lib/time";
import { verifyBankAccountAction, withdrawalApproveAction, withdrawalPayAction, withdrawalRejectAction, withdrawalReviewAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, EmptyState, PageHeader, StatCard, StatusBadge, STATUS_LABEL } from "@/components/ui";

export const metadata = { title: "Retiros · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const ACTIVE: WithdrawalStatus[] = ["REQUESTED", "IN_REVIEW", "APPROVED"];
const FILTERS: WithdrawalStatus[] = ["REQUESTED", "IN_REVIEW", "APPROVED", "PAID", "REJECTED"];

const STEPS: { status: WithdrawalStatus; label: string }[] = [
  { status: "REQUESTED", label: "Solicitado" },
  { status: "IN_REVIEW", label: "En revisión" },
  { status: "APPROVED", label: "Aprobado" },
  { status: "PAID", label: "Pagado" },
];

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active ? "bg-brand-gradient text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"}`}
    >
      {children}
    </Link>
  );
}

function snap(json: Prisma.JsonValue) {
  const o = (json && typeof json === "object" && !Array.isArray(json) ? json : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  return { holder: s("holderName"), doc: s("holderDoc"), bank: s("bank"), account: s("accountNumber"), type: s("accountType"), alias: s("alias") };
}

function Progress({ status }: { status: WithdrawalStatus }) {
  if (status === "REJECTED" || status === "CANCELLED") return null;
  const idx = STEPS.findIndex((s) => s.status === status);
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      {STEPS.map((s, i) => (
        <li key={s.status} className="flex items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 ${i <= idx ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-400"}`}>{s.label}</span>
          {i < STEPS.length - 1 && <ArrowRight className={`h-3 w-3 ${i < idx ? "text-brand-400" : "text-slate-300"}`} />}
        </li>
      ))}
    </ol>
  );
}

function Field({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`text-sm text-navy-900 ${mono ? "font-mono" : ""}`}>{value || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

function todayLocal() {
  const p = zonedParts(new Date());
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export default async function WithdrawalsAdminPage({ searchParams }: { searchParams: SP }) {
  const me = await requireUser(ADMIN_ROLES);
  const finance = can.manageFinance(me.role);
  const sp = await searchParams;
  const estadoRaw = typeof sp.estado === "string" ? sp.estado : "";
  const estado: WithdrawalStatus | "TODOS" | "ACTIVOS" =
    (FILTERS as string[]).includes(estadoRaw) ? (estadoRaw as WithdrawalStatus) : estadoRaw === "TODOS" ? "TODOS" : "ACTIVOS";

  const where: Prisma.WithdrawalWhereInput =
    estado === "ACTIVOS" ? { status: { in: ACTIVE } } : estado === "TODOS" ? {} : { status: estado };

  // Liberar saldos cuyo período de seguridad venció, para que los disponibles mostrados estén al día
  await releaseDueFunds();

  const [items, counts] = await Promise.all([
    db.withdrawal.findMany({
      where,
      orderBy: { createdAt: estado === "ACTIVOS" ? "asc" : "desc" },
      take: 150,
      include: { teacher: { select: { id: true, user: { select: { name: true, avatarUrl: true, email: true } }, bankAccount: { select: { holderName: true, holderDoc: true, bank: true, accountType: true, accountNumber: true, alias: true, verifiedAt: true } } } } },
    }),
    db.withdrawal.groupBy({ by: ["status"], _count: true, _sum: { amount: true } }),
  ]);

  const teacherIds = [...new Set(items.map((w) => w.teacherId))];
  const balances = new Map<string, TeacherBalances>(
    await Promise.all(teacherIds.map(async (id) => [id, await teacherBalances(id)] as const)),
  );
  const staffIds = [...new Set(items.flatMap((w) => [w.approvedById, w.paidById]).filter((x): x is string => !!x))];
  const staff = new Map((await db.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true, avatarUrl: true } })).map((u) => [u.id, u.name]));

  const c = (s: WithdrawalStatus) => counts.find((x) => x.status === s);
  const activeCount = ACTIVE.reduce((a, s) => a + (c(s)?._count ?? 0), 0);
  const today = todayLocal();

  return (
    <>
      <PageHeader title="Retiros" subtitle="Solicitudes de retiro de profesores: revisión, aprobación y registro de la transferencia" />
      {!finance && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Modo solo lectura: solo Super Admin o Finanzas pueden procesar retiros.</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Solicitados" value={c("REQUESTED")?._count ?? 0} hint={gs(c("REQUESTED")?._sum.amount ?? 0)} icon={<Wallet className="h-5 w-5" />} tone="amber" />
        <StatCard label="En revisión" value={c("IN_REVIEW")?._count ?? 0} hint={gs(c("IN_REVIEW")?._sum.amount ?? 0)} icon={<Eye className="h-5 w-5" />} tone="blue" />
        <StatCard label="Aprobados por transferir" value={c("APPROVED")?._count ?? 0} hint={gs(c("APPROVED")?._sum.amount ?? 0)} icon={<CheckCircle2 className="h-5 w-5" />} tone="violet" />
        <StatCard label="Pagados (histórico)" value={c("PAID")?._count ?? 0} hint={gs(c("PAID")?._sum.amount ?? 0)} icon={<Banknote className="h-5 w-5" />} tone="solid" />
      </div>

      <nav className="my-5 flex flex-wrap gap-2" aria-label="Filtrar por estado">
        <Chip href="/panel/admin/retiros" active={estado === "ACTIVOS"}>Por procesar ({activeCount})</Chip>
        {FILTERS.map((s) => (
          <Chip key={s} href={`/panel/admin/retiros?estado=${s}`} active={estado === s}>{STATUS_LABEL[s]} ({c(s)?._count ?? 0})</Chip>
        ))}
        <Chip href="/panel/admin/retiros?estado=TODOS" active={estado === "TODOS"}>Todos</Chip>
      </nav>

      {items.length === 0 ? (
        <EmptyState title="No hay retiros con este filtro" text={estado === "ACTIVOS" ? "¡Todo al día! No hay solicitudes por procesar." : undefined} />
      ) : (
        <div className="space-y-4">
          {items.map((w) => {
            const b = snap(w.bankSnapshot);
            const bal = balances.get(w.teacherId);
            const canReview = finance && w.status === "REQUESTED";
            const current = w.teacher.bankAccount;
            const destinationVerified = withdrawalDestinationVerified(w.bankSnapshot, current);
            const currentDiffers = !!current && (current.accountNumber !== b.account || current.bank !== b.bank);
            const canVerify = finance && !!current && !current.verifiedAt && ACTIVE.includes(w.status);
            const canApprove = finance && (w.status === "REQUESTED" || w.status === "IN_REVIEW") && destinationVerified;
            const canReject = finance && ACTIVE.includes(w.status);
            const approvedByMe = w.approvedById === me.id;
            const canPay = finance && w.status === "APPROVED" && (!approvedByMe || me.role === "SUPER_ADMIN");
            return (
              <article key={w.id} className="card p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <Avatar name={w.teacher.user.name} src={w.teacher.user.avatarUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-navy-900">{w.teacher.user.name}</h3>
                      <StatusBadge status={w.status} />
                    </div>
                    <p className="text-xs text-slate-500">{w.teacher.user.email} · Solicitado {fmtDateTime(w.createdAt)} · <span className="font-mono">#{w.id.slice(0, 8)}</span></p>
                    <div className="mt-2"><Progress status={w.status} /></div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-slate-500">Importe</p>
                    <p className="text-2xl font-bold tracking-tight text-navy-900">{gs(w.amount)}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy-900"><Landmark className="h-4 w-4 text-brand-600" />Cuenta destino (al solicitar)</p>
                    <dl className="grid grid-cols-2 gap-2">
                      <Field label="Titular" value={b.holder} />
                      <Field label="Documento" value={b.doc} />
                      <Field label="Banco" value={b.bank} />
                      <Field label="Tipo" value={b.type} />
                      <Field label="Cuenta" value={b.account} mono />
                      <Field label="Alias" value={b.alias} mono />
                    </dl>
                    {destinationVerified ? (
                      <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" />Cuenta destino verificada</p>
                    ) : (
                      <p className="mt-2 text-[11px] font-semibold text-amber-700">Cuenta destino sin verificar: no se puede aprobar.</p>
                    )}
                    {currentDiffers && (
                      <p className="mt-1 text-[11px] text-rose-600">
                        El profesor cambió su cuenta después de solicitar el retiro (actual: {current?.bank} · {current?.accountNumber}). Se paga a la cuenta de la solicitud o se rechaza.
                      </p>
                    )}
                    {canVerify && current && !currentDiffers && (
                      <ActionForm action={verifyBankAccountAction} className="mt-3">
                        <input type="hidden" name="teacherId" value={w.teacherId} />
                        <input type="hidden" name="accountNumber" value={current.accountNumber} />
                        <p className="mb-2 text-[11px] text-slate-500">
                          Confirmá que el titular ({current.holderName}, doc. {current.holderDoc}) coincide con el profesor antes de verificar.
                        </p>
                        <SubmitButton className="btn btn-outline btn-sm"><ShieldCheck className="h-4 w-4" />Verificar cuenta</SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy-900"><Wallet className="h-4 w-4 text-brand-600" />Saldos actuales del profesor</p>
                    {bal ? (
                      <dl className="grid grid-cols-2 gap-2">
                        <Field label="Disponible" value={gs(bal.available)} />
                        <Field label="Retiro solicitado" value={gs(bal.requested)} />
                        <Field label="Pendiente" value={gs(bal.pending)} />
                        <Field label="Retenido" value={gs(bal.held)} />
                        <Field label="Total retirado" value={gs(bal.paidOut)} />
                      </dl>
                    ) : null}
                    {bal && ACTIVE.includes(w.status) && bal.requested < w.amount && (
                      <p className="mt-2 text-[11px] font-semibold text-rose-600">El saldo reservado no cubre este retiro: revisar el libro.</p>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy-900"><FileCheck2 className="h-4 w-4 text-brand-600" />Trazabilidad</p>
                    <dl className="grid grid-cols-1 gap-2">
                      {w.approvedById && <Field label="Aprobado por" value={`${staff.get(w.approvedById) ?? "—"} · ${w.approvedAt ? fmtDateTime(w.approvedAt) : ""}`} />}
                      {w.status === "PAID" && (
                        <>
                          <Field label="Transferencia" value={`${w.transferBank ?? ""} · ref. ${w.transferRef ?? ""}`} />
                          <Field label="Fecha de transferencia" value={w.transferDate ? fmtDate(w.transferDate) : ""} />
                          <Field label="Comprobante" value={w.receiptNote} />
                          {w.paidById && <Field label="Pago registrado por" value={`${staff.get(w.paidById) ?? "—"} · ${w.paidAt ? fmtDateTime(w.paidAt) : ""}`} />}
                        </>
                      )}
                      {w.status === "REJECTED" && <Field label="Motivo del rechazo" value={w.reviewNote} />}
                      {!w.approvedById && w.status !== "REJECTED" && w.status !== "PAID" && <p className="text-xs text-slate-400">Sin acciones registradas todavía.</p>}
                    </dl>
                  </div>
                </div>

                {finance && w.status === "APPROVED" && approvedByMe && (
                  <p className="mt-3 text-xs text-amber-700">
                    {me.role === "SUPER_ADMIN"
                      ? "Aprobaste este retiro: si registrás también la transferencia, quedará auditado como excepción a la separación de funciones."
                      : "Aprobaste este retiro: otra persona de Finanzas (o un Super Admin) debe registrar la transferencia."}
                  </p>
                )}
                {(canReview || canApprove || canReject || canPay) && (
                  <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-4">
                    {canReview && (
                      <ActionForm action={withdrawalReviewAction}>
                        <input type="hidden" name="withdrawalId" value={w.id} />
                        <SubmitButton className="btn btn-outline btn-sm"><Eye className="h-4 w-4" />Marcar en revisión</SubmitButton>
                      </ActionForm>
                    )}
                    {canApprove && (
                      <ActionForm action={withdrawalApproveAction}>
                        <input type="hidden" name="withdrawalId" value={w.id} />
                        <SubmitButton className="btn btn-success btn-sm"><CheckCircle2 className="h-4 w-4" />Aprobar</SubmitButton>
                      </ActionForm>
                    )}
                    {canPay && (
                      <details className="w-full sm:w-auto" open>
                        <summary className="btn btn-primary btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden"><Banknote className="h-4 w-4" />Registrar transferencia</summary>
                        <div className="mt-3 rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
                          <ActionForm action={withdrawalPayAction}>
                            <input type="hidden" name="withdrawalId" value={w.id} />
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <div>
                                <label className="label" htmlFor={`tb-${w.id}`}>Banco de origen / transferencia *</label>
                                <input id={`tb-${w.id}`} name="transferBank" required minLength={2} defaultValue={b.bank} className="input" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`tr-${w.id}`}>N° / referencia *</label>
                                <input id={`tr-${w.id}`} name="transferRef" required minLength={3} placeholder="Ej.: TRF-123456" className="input" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`td-${w.id}`}>Fecha de transferencia *</label>
                                <input id={`td-${w.id}`} name="transferDate" type="date" required max={today} defaultValue={today} className="input" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`rn-${w.id}`}>Comprobante *</label>
                                <input id={`rn-${w.id}`} name="receiptNote" required minLength={3} placeholder="N° de comprobante / observación" className="input" />
                              </div>
                            </div>
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                              <Paperclip className="h-3.5 w-3.5" />
                              La carga del archivo del comprobante (PDF/imagen) estará disponible próximamente; por ahora registrá su número y descripción.
                            </p>
                            <div className="mt-3 flex justify-end">
                              <SubmitButton className="btn btn-primary btn-sm">Confirmar pago de {gs(w.amount)}</SubmitButton>
                            </div>
                          </ActionForm>
                        </div>
                      </details>
                    )}
                    {canReject && (
                      <details className="w-full sm:w-auto">
                        <summary className="btn btn-danger btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden"><XCircle className="h-4 w-4" />Rechazar</summary>
                        <div className="mt-3 w-full rounded-2xl border border-rose-100 bg-rose-50/40 p-4 sm:w-96">
                          <ActionForm action={withdrawalRejectAction}>
                            <input type="hidden" name="withdrawalId" value={w.id} />
                            <label className="label" htmlFor={`rr-${w.id}`}>Motivo del rechazo *</label>
                            <textarea id={`rr-${w.id}`} name="reason" required minLength={5} rows={3} className="input" placeholder="Ej.: los datos bancarios no coinciden con el titular" />
                            <p className="mt-2 text-xs text-slate-500">El importe vuelve al saldo disponible del profesor (asiento compensatorio).</p>
                            <div className="mt-2 flex justify-end">
                              <SubmitButton className="btn btn-danger btn-sm">Confirmar rechazo</SubmitButton>
                            </div>
                          </ActionForm>
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
