import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowUpRight, Banknote, CalendarClock, CreditCard, GraduationCap, Landmark, Percent, QrCode, ShieldCheck, UserPlus, Users, Wallet,
} from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, ROLE_LABEL, can, requireUser } from "@/lib/auth";
import { fmtDateTime, gs, TZ } from "@/lib/format";
import { zonedParts, zonedToUtc } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { releaseDueFunds } from "@/lib/ledger";
import { Avatar, PageHeader, StatCard, StatusBadge } from "@/components/ui";

export const metadata = { title: "Dashboard · Panel de Administración" };

// ───────── utilidades de fechas (Asunción) ─────────

function monthStart(offset: number) {
  const p = zonedParts(new Date());
  let y = p.year;
  let m = p.month + offset;
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  return zonedToUtc(y, m, 1, 0);
}

const monthFmt = new Intl.DateTimeFormat("es-PY", { timeZone: TZ, month: "short" });
const monthLabel = (d: Date) => {
  const s = monthFmt.format(new Date(d.getTime() + 12 * 3600_000)).replace(".", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function compactGs(n: number) {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1).replace(".", ",")} M`;
  if (a >= 1_000) return `${Math.round(n / 1_000)} k`;
  return String(n);
}

function niceMax(v: number) {
  if (v <= 0) return 100_000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

const ACTION_LABEL: Record<string, string> = {
  "user.register": "se registró",
  "user.suspend": "suspendió un usuario",
  "user.reactivate": "reactivó un usuario",
  "user.role_change": "cambió el rol de un usuario",
  "teacher.approved": "aprobó un profesor",
  "teacher.rejected": "rechazó un profesor",
  "teacher.needs_update": "pidió actualización a un profesor",
  "teacher.suspended": "suspendió un profesor",
  "teacher.in_review": "tomó en revisión un perfil",
  "teacher.feature": "destacó un profesor",
  "teacher.unfeature": "quitó un destacado",
  "booking.cancel": "canceló una reserva",
  "booking.complete": "finalizó una clase",
  "payment.confirmed": "Pago confirmado",
  "payment.amount_mismatch": "Pago con importe inconsistente",
  "withdrawal.in_review": "puso un retiro en revisión",
  "withdrawal.approve": "aprobó un retiro",
  "withdrawal.reject": "rechazó un retiro",
  "withdrawal.paid": "registró la transferencia de un retiro",
  "withdrawal.sod_override": "aprobó y pagó el mismo retiro (excepción)",
  "bank.verify": "verificó una cuenta bancaria",
  "payment.auto_refund": "Reembolso automático de pago",
  "subject.create": "creó una materia",
  "subject.update": "editó una materia",
  "subject.delete": "eliminó una materia",
  "settings.update": "actualizó la configuración",
};

// ───────── gráficos SVG (sin librerías) ─────────

type Point = { label: string; gross: number; commission: number };

function RevenueChart({ data }: { data: Point[] }) {
  const W = 640;
  const H = 250;
  const pad = { l: 56, r: 18, t: 18, b: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.gross, d.commission))));
  const x = (i: number) => pad.l + (data.length === 1 ? iw / 2 : (i * iw) / (data.length - 1));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const line = (k: "gross" | "commission") => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(" ");
  const area = (k: "gross" | "commission") => `${line(k)} L${x(data.length - 1).toFixed(1)},${pad.t + ih} L${x(0).toFixed(1)},${pad.t + ih} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ingresos brutos y comisión por mes, últimos 6 meses">
      <defs>
        <linearGradient id="rev-gross" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2639cc" stopOpacity="0.28" />
          <stop offset="1" stopColor="#2639cc" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="rev-comm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f6bff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#2f6bff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#ececf4" strokeDasharray={t === 0 ? undefined : "4 4"} />
          <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8b8ea8">{compactGs(t)}</text>
        </g>
      ))}
      {data.map((d, i) => (
        <text key={d.label} x={x(i)} y={H - 10} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#6b6e8f">{d.label}</text>
      ))}
      <path d={area("gross")} fill="url(#rev-gross)" />
      <path d={area("commission")} fill="url(#rev-comm)" />
      <path d={line("gross")} fill="none" stroke="#2639cc" strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round" />
      <path d={line("commission")} fill="none" stroke="#2f6bff" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => (
        <g key={`p-${d.label}`}>
          <circle cx={x(i)} cy={y(d.gross)} r="4.5" fill="#fff" stroke="#2639cc" strokeWidth="2.5">
            <title>{`${d.label} · Ingresos brutos: ${gs(d.gross)}`}</title>
          </circle>
          <circle cx={x(i)} cy={y(d.commission)} r="4" fill="#fff" stroke="#2f6bff" strokeWidth="2.25">
            <title>{`${d.label} · Comisión: ${gs(d.commission)}`}</title>
          </circle>
        </g>
      ))}
    </svg>
  );
}

type Slice = { label: string; count: number; amount: number; color: string; icon: ReactNode };

function Donut({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((a, s) => a + s.count, 0);
  const r = 62;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label="Distribución de pagos por método">
          <circle cx="80" cy="80" r={r} fill="none" stroke="#f0f0f7" strokeWidth="20" />
          {total > 0 &&
            slices.map((s) => {
              const len = (s.count / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="20"
                  strokeDasharray={`${Math.max(len - 2, 0)} ${c}`}
                  strokeDashoffset={-acc}
                >
                  <title>{`${s.label}: ${s.count} pagos · ${gs(s.amount)}`}</title>
                </circle>
              );
              acc += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-navy-900">{total}</span>
          <span className="text-xs font-medium text-slate-500">pagos</span>
        </div>
      </div>
      <ul className="w-full space-y-3">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: s.color }}>{s.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-navy-900">{s.label}</p>
              <p className="text-xs text-slate-500">{s.count} pagos · {gs(s.amount)}</p>
            </div>
            <span className="text-sm font-bold text-navy-900">{total ? Math.round((s.count / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────── página ─────────

export default async function AdminDashboard() {
  const me = await requireUser(ADMIN_ROLES);
  // Liberar saldos con período de seguridad vencido antes de calcular los totales del libro
  await releaseDueFunds();
  const settings = await getSettings();
  const now = new Date();
  const starts = [-5, -4, -3, -2, -1, 0].map(monthStart);
  const thisMonth = starts[5];

  const [
    usersCount, newUsersMonth, approvedTeachers, pendingTeachers, upcoming, pendingWd, ledgerRows, byMethod, audits, newUsers, withdrawals,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: thisMonth } } }),
    db.teacherProfile.count({ where: { status: "APPROVED" } }),
    db.teacherProfile.count({ where: { status: { in: ["SUBMITTED", "IN_REVIEW"] } } }),
    db.booking.count({ where: { status: "CONFIRMED", startAt: { gt: now } } }),
    db.withdrawal.aggregate({ where: { status: { in: ["REQUESTED", "IN_REVIEW", "APPROVED"] } }, _count: true, _sum: { amount: true } }),
    db.ledgerEntry.findMany({
      where: {
        createdAt: { gte: starts[0] },
        OR: [{ journalType: "PAYMENT", account: "ESCROW" }, { account: "PLATFORM_REVENUE" }],
      },
      select: { account: true, amount: true, createdAt: true },
    }),
    db.paymentOrder.groupBy({ by: ["method"], where: { status: "PAID" }, _count: true, _sum: { amount: true } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true } } } }),
    db.user.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { id: true, name: true, role: true, createdAt: true } }),
    db.withdrawal.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { teacher: { include: { user: { select: { name: true } } } } } }),
  ]);

  const series: Point[] = starts.map((s) => ({ label: monthLabel(s), gross: 0, commission: 0 }));
  for (const r of ledgerRows) {
    let idx = 0;
    for (let i = starts.length - 1; i >= 0; i--) if (r.createdAt >= starts[i]) { idx = i; break; }
    if (r.account === "ESCROW") series[idx].gross += r.amount;
    else series[idx].commission += r.amount;
  }
  const grossMonth = series[5].gross;
  const commMonth = series[5].commission;
  const prevGross = series[4].gross;
  const growth = prevGross > 0 ? Math.round(((grossMonth - prevGross) / prevGross) * 100) : null;

  const method = (m: "QR" | "CARD") => byMethod.find((r) => r.method === m);
  const slices: Slice[] = [
    { label: "QR", count: method("QR")?._count ?? 0, amount: method("QR")?._sum.amount ?? 0, color: "#2639cc", icon: <QrCode className="h-4 w-4" /> },
    { label: "Tarjeta", count: method("CARD")?._count ?? 0, amount: method("CARD")?._sum.amount ?? 0, color: "#2f6bff", icon: <CreditCard className="h-4 w-4" /> },
  ];

  type Activity = { key: string; at: Date; who: string; text: ReactNode; icon: ReactNode; tone: string; badge?: string };
  const activity: Activity[] = [
    ...audits.map((a) => ({
      key: `a-${a.id}`,
      at: a.createdAt,
      who: a.actor?.name ?? "Sistema",
      text: (
        <>
          <b className="font-semibold text-navy-900">{a.actor?.name ?? "Sistema"}</b> {ACTION_LABEL[a.action] ?? a.action}
        </>
      ),
      icon: <ShieldCheck className="h-4 w-4" />,
      tone: "bg-brand-50 text-brand-600",
    })),
    ...newUsers.map((u) => ({
      key: `u-${u.id}`,
      at: u.createdAt,
      who: u.name,
      text: (
        <>
          Nuevo usuario: <b className="font-semibold text-navy-900">{u.name}</b> ({ROLE_LABEL[u.role]})
        </>
      ),
      icon: <UserPlus className="h-4 w-4" />,
      tone: "bg-emerald-50 text-emerald-600",
    })),
    ...withdrawals.map((w) => ({
      key: `w-${w.id}`,
      at: w.createdAt,
      who: w.teacher.user.name,
      text: (
        <>
          <b className="font-semibold text-navy-900">{w.teacher.user.name}</b> solicitó un retiro de {gs(w.amount)}
        </>
      ),
      icon: <Landmark className="h-4 w-4" />,
      tone: "bg-amber-50 text-amber-600",
      badge: w.status,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 10);

  return (
    <>
      <PageHeader
        title={`Hola, ${me.name.split(" ")[0]}`}
        subtitle="Resumen general de AulaLive · importes en guaraníes, horario de Asunción"
        actions={
          can.manageFinance(me.role) ? (
            <Link href="/panel/admin/pagos" className="btn btn-outline btn-sm">
              Ver libro contable <ArrowUpRight className="h-4 w-4" />
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Usuarios totales" value={usersCount.toLocaleString("es-PY")} hint={`+${newUsersMonth} este mes`} icon={<Users className="h-5 w-5" />} tone="violet" href="/panel/admin/usuarios" />
        <StatCard label="Profesores aprobados" value={approvedTeachers} hint={pendingTeachers ? `${pendingTeachers} pendientes de revisión` : "Sin pendientes"} icon={<GraduationCap className="h-5 w-5" />} tone="blue" href="/panel/admin/profesores" />
        <StatCard
          label="Ingresos del mes"
          value={gs(grossMonth)}
          hint={growth === null ? "Pagos cobrados (bruto)" : `${growth >= 0 ? "+" : ""}${growth}% vs. mes anterior`}
          icon={<Banknote className="h-5 w-5" />}
          tone="solid"
        />
        <StatCard label="Comisión del mes" value={gs(commMonth)} hint={`${settings.commissionPct}% de clases completadas`} icon={<Percent className="h-5 w-5" />} tone="green" />
        <StatCard label="Reservas próximas" value={upcoming} hint="Clases confirmadas" icon={<CalendarClock className="h-5 w-5" />} tone="violet" href="/panel/admin/reservas?estado=CONFIRMED" />
        <StatCard
          label="Retiros pendientes"
          value={pendingWd._count}
          hint={gs(pendingWd._sum.amount ?? 0)}
          icon={<Wallet className="h-5 w-5" />}
          tone="amber"
          href="/panel/admin/retiros"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy-900">Ingresos por mes</h2>
              <p className="text-xs text-slate-500">Últimos 6 meses · bruto cobrado vs. comisión AulaLive</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2639cc]" /> Ingresos brutos</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2f6bff]" /> Comisión</span>
            </div>
          </div>
          <RevenueChart data={series} />
        </section>

        <section className="card p-5">
          <h2 className="text-base font-bold text-navy-900">Pagos por método</h2>
          <p className="mb-4 text-xs text-slate-500">Órdenes pagadas (histórico)</p>
          <Donut slices={slices} />
        </section>
      </div>

      <section className="card mt-6 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-900">Últimas actividades</h2>
          <Link href="/panel/admin/auditoria" className="text-sm font-semibold text-brand-600 hover:underline">Ver auditoría</Link>
        </div>
        {activity.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Todavía no hay actividad.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activity.map((a) => (
              <li key={a.key} className="flex items-center gap-3 py-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${a.tone}`}>{a.icon}</span>
                <Avatar name={a.who} size={30} className="hidden sm:inline-flex" />
                <p className="min-w-0 flex-1 text-sm text-slate-600">{a.text}</p>
                {a.badge && <StatusBadge status={a.badge} />}
                <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
