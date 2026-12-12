import Link from "next/link";
import type { LedgerAccount, PaymentStatus } from "@prisma/client";
import { BookOpenCheck, CheckCircle2, CreditCard, Landmark, Lock, PiggyBank, QrCode, ShieldAlert, ShieldCheck, Users, Webhook } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { JOURNAL_LABEL } from "@/lib/ledger";
import { fmtDateTime, gs } from "@/lib/format";
import { Badge, EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Pagos y libro contable · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const ACCOUNT_LABEL: Record<LedgerAccount, string> = {
  EXTERNAL: "Externo (pasarela/bancos)",
  ESCROW: "Custodia (escrow)",
  TEACHER_PENDING: "Profesor · pendiente",
  TEACHER_HELD: "Profesor · retenido",
  TEACHER_AVAILABLE: "Profesor · disponible",
  TEACHER_REQUESTED: "Profesor · retiro solicitado",
  PLATFORM_REVENUE: "Comisión AulaLive",
};
const TEACHER_ACCOUNTS: LedgerAccount[] = ["TEACHER_PENDING", "TEACHER_HELD", "TEACHER_AVAILABLE", "TEACHER_REQUESTED"];
const PAYMENT_STATUSES: PaymentStatus[] = ["CREATED", "PAID", "FAILED", "EXPIRED", "REFUNDED"];
const PAYMENT_LABEL: Record<PaymentStatus, string> = { CREATED: "Creada", PAID: "Pagada", FAILED: "Fallida", EXPIRED: "Expirada", REFUNDED: "Reembolsada" };

function signed(n: number) {
  return n === 0 ? gs(0) : `${n > 0 ? "+" : "−"}${gs(Math.abs(n))}`;
}

export default async function PaymentsAdminPage({ searchParams }: { searchParams: SP }) {
  // Libro contable y pagos: solo Finanzas / Super Admin (los moderadores vuelven al dashboard)
  await requireUser(["SUPER_ADMIN", "FINANCE"]);
  const sp = await searchParams;
  const estadoRaw = typeof sp.estado === "string" ? sp.estado : "";
  const estado = (PAYMENT_STATUSES as string[]).includes(estadoRaw) ? (estadoRaw as PaymentStatus) : null;

  const [balances, paidAgg, orders, recentEntries, webhooks] = await Promise.all([
    db.ledgerEntry.groupBy({ by: ["account"], _sum: { amount: true } }),
    db.paymentOrder.aggregate({ where: { status: "PAID" }, _sum: { amount: true, processorFee: true }, _count: true }),
    db.paymentOrder.findMany({
      where: estado ? { status: estado } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { student: { select: { name: true, email: true } }, booking: { select: { id: true, title: true, startAt: true } } },
    }),
    db.ledgerEntry.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { journalId: true } }),
    db.paymentWebhook.findMany({ orderBy: { receivedAt: "desc" }, take: 50, select: { id: true, eventId: true, type: true, signatureOk: true, result: true, receivedAt: true } }),
  ]);

  // Traer los asientos completos de las últimas 100 líneas para mostrarlos balanceados
  const journalIds = [...new Set(recentEntries.map((e) => e.journalId))];
  const lines = await db.ledgerEntry.findMany({
    where: { journalId: { in: journalIds } },
    orderBy: [{ createdAt: "desc" }, { amount: "asc" }],
    include: { teacher: { select: { user: { select: { name: true } } } } },
  });
  const journals = journalIds
    .map((id) => {
      const ls = lines.filter((l) => l.journalId === id);
      return { id, lines: ls, first: ls[0], sum: ls.reduce((a, l) => a + l.amount, 0) };
    })
    .filter((j) => j.first);

  const bal = (a: LedgerAccount) => balances.find((b) => b.account === a)?._sum.amount ?? 0;
  const escrow = bal("ESCROW");
  const revenue = bal("PLATFORM_REVENUE");
  const teacherLiab = TEACHER_ACCOUNTS.reduce((a, k) => a + bal(k), 0);
  const external = bal("EXTERNAL");
  const ledgerTotal = balances.reduce((a, b) => a + (b._sum.amount ?? 0), 0);

  return (
    <>
      <PageHeader title="Pagos y libro contable" subtitle="Órdenes de pago, libro de doble partida inmutable y webhooks de la pasarela" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="En custodia (escrow)" value={gs(escrow)} hint="Cobrado, clase aún no completada" icon={<Lock className="h-5 w-5" />} tone="blue" />
        <StatCard label="Comisión AulaLive acumulada" value={gs(revenue)} hint="Saldo de PLATFORM_REVENUE" icon={<PiggyBank className="h-5 w-5" />} tone="solid" />
        <StatCard label="Pasivo con profesores" value={gs(teacherLiab)} hint="Pendiente + retenido + disponible + solicitado" icon={<Users className="h-5 w-5" />} tone="violet" />
        <StatCard
          label="Costo de pasarela (aparte)"
          value={gs(paidAgg._sum.processorFee ?? 0)}
          hint={`${paidAgg._count} pagos · ${gs(paidAgg._sum.amount ?? 0)} cobrados`}
          icon={<CreditCard className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      <section className="card mt-6 p-5">
        <h2 className="mb-3 text-base font-bold text-navy-900">Saldos por cuenta</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(ACCOUNT_LABEL) as LedgerAccount[]).map((a) => (
            <div key={a} className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold text-slate-500">{ACCOUNT_LABEL[a]}</p>
              <p className={`mt-0.5 font-bold ${bal(a) < 0 ? "text-rose-600" : "text-navy-900"}`}>{signed(bal(a))}</p>
            </div>
          ))}
          <div className={`flex items-center gap-2 rounded-xl px-4 py-3 ${ledgerTotal === 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
            {ledgerTotal === 0 ? <CheckCircle2 className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
            <div>
              <p className="text-xs font-semibold">Control de cuadre</p>
              <p className="text-sm font-bold">{ledgerTotal === 0 ? "Libro balanceado (suma 0)" : `Descuadre: ${gs(ledgerTotal)}`}</p>
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Convención: cada asiento suma 0. EXTERNAL negativo ({gs(Math.abs(Math.min(external, 0)))}) refleja el dinero neto ingresado desde la pasarela.
          El costo del procesador se registra en cada orden por separado y no se descuenta de la comisión del 20%.
        </p>
      </section>

      {/* Órdenes de pago */}
      <section className="card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-navy-900"><CreditCard className="h-5 w-5 text-brand-600" />Órdenes de pago</h2>
          <div className="flex flex-wrap gap-2">
            <Link href="/panel/admin/pagos" className={`rounded-full px-3 py-1 text-xs font-semibold ${!estado ? "bg-brand-gradient text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>Todas</Link>
            {PAYMENT_STATUSES.map((s) => (
              <Link key={s} href={`/panel/admin/pagos?estado=${s}`} className={`rounded-full px-3 py-1 text-xs font-semibold ${estado === s ? "bg-brand-gradient text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
                {PAYMENT_LABEL[s]}
              </Link>
            ))}
          </div>
        </div>
        {orders.length === 0 ? (
          <div className="p-5"><EmptyState title="Sin órdenes de pago" /></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="table min-w-[1000px]">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Alumno</th>
                  <th>Reserva</th>
                  <th>Método</th>
                  <th className="text-right">Importe</th>
                  <th className="text-right">Costo pasarela</th>
                  <th>Referencia</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap text-xs text-slate-500">
                      {fmtDateTime(o.createdAt)}
                      {o.paidAt && <span className="block text-emerald-600">Pagado {fmtDateTime(o.paidAt)}</span>}
                    </td>
                    <td>
                      <p className="font-medium text-navy-900">{o.student.name}</p>
                      <p className="text-xs text-slate-500">{o.student.email}</p>
                    </td>
                    <td>
                      <p className="max-w-[220px] truncate text-slate-700">{o.booking.title}</p>
                      <p className="text-xs text-slate-500">{fmtDateTime(o.booking.startAt)}</p>
                    </td>
                    <td>
                      {o.method === "QR" ? (
                        <Badge tone="violet"><QrCode className="h-3 w-3" />QR</Badge>
                      ) : o.method === "CARD" ? (
                        <Badge tone="blue"><CreditCard className="h-3 w-3" />Tarjeta</Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold text-navy-900">{gs(o.amount)}</td>
                    <td className="whitespace-nowrap text-right text-slate-500">{o.processorFee ? gs(o.processorFee) : "—"}</td>
                    <td className="font-mono text-xs text-slate-500">{o.providerRef}</td>
                    <td><Badge tone={o.status === "PAID" ? "green" : o.status === "CREATED" ? "amber" : o.status === "FAILED" ? "red" : "gray"}>{PAYMENT_LABEL[o.status]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Libro contable */}
      <section className="card mt-6 p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-navy-900"><BookOpenCheck className="h-5 w-5 text-brand-600" />Libro contable · últimos asientos</h2>
        <p className="mb-4 text-xs text-slate-500">Asientos completos de los últimos 100 movimientos. Los registros son inmutables: las correcciones se hacen con asientos compensatorios.</p>
        {journals.length === 0 ? (
          <EmptyState title="Sin movimientos todavía" />
        ) : (
          <div className="space-y-3">
            {journals.map((j) => (
              <div key={j.id} className="rounded-xl border border-slate-100">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                  <Badge tone="violet">{JOURNAL_LABEL[j.first.journalType] ?? j.first.journalType}</Badge>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{j.first.memo}</span>
                  <span className="text-xs text-slate-400">{fmtDateTime(j.first.createdAt)}</span>
                  {j.sum === 0 ? (
                    <Badge tone="green"><ShieldCheck className="h-3 w-3" />Balanceado</Badge>
                  ) : (
                    <Badge tone="red"><ShieldAlert className="h-3 w-3" />Descuadre {gs(j.sum)}</Badge>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="table min-w-[560px]">
                    <tbody>
                      {j.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="w-1/2">
                            <span className="font-medium text-navy-900">{ACCOUNT_LABEL[l.account]}</span>
                            {l.teacher && <span className="ml-1 text-xs text-slate-500">· {l.teacher.user.name}</span>}
                          </td>
                          <td className="text-xs text-slate-400">
                            {l.bookingId && <span className="font-mono">reserva {l.bookingId.slice(0, 8)} </span>}
                            {l.withdrawalId && <span className="font-mono">retiro {l.withdrawalId.slice(0, 8)}</span>}
                          </td>
                          <td className={`whitespace-nowrap text-right font-semibold ${l.amount < 0 ? "text-rose-600" : "text-emerald-600"}`}>{signed(l.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Webhooks */}
      <section className="card mt-6">
        <h2 className="flex items-center gap-2 px-5 pt-5 text-base font-bold text-navy-900"><Webhook className="h-5 w-5 text-brand-600" />Webhooks recibidos</h2>
        <p className="px-5 text-xs text-slate-500">Cada evento se procesa una sola vez (idempotencia por eventId). Se muestran los últimos 50.</p>
        {webhooks.length === 0 ? (
          <div className="p-5"><EmptyState title="Sin webhooks recibidos" /></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="table min-w-[760px]">
              <thead>
                <tr>
                  <th>Recibido</th>
                  <th>Event ID</th>
                  <th>Tipo</th>
                  <th>Firma</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {webhooks.map((w) => (
                  <tr key={w.id}>
                    <td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(w.receivedAt)}</td>
                    <td className="font-mono text-xs text-slate-600">{w.eventId}</td>
                    <td><Badge tone="gray">{w.type}</Badge></td>
                    <td>{w.signatureOk ? <Badge tone="green">Válida</Badge> : <Badge tone="red">Inválida</Badge>}</td>
                    <td className="text-sm text-slate-700">{w.result || <span className="text-slate-400">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
        <Landmark className="h-4 w-4" /> Los retiros de profesores se gestionan en <Link href="/panel/admin/retiros" className="font-semibold text-brand-600 hover:underline">Retiros</Link>.
      </p>
    </>
  );
}
