import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarCheck, CalendarDays, CheckCircle2, Circle, Clock,
  GraduationCap, Landmark, MessageSquareQuote, Receipt, Repeat, Sparkles, Star, Timer, TrendingUp, Users, Video, Wallet,
} from "lucide-react";
import type { TeacherStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { releaseDueFunds, splitAmount, teacherBalances } from "@/lib/ledger";
import { getSettings } from "@/lib/settings";
import { TZ, fmtTime, fmtWeekday, gs } from "@/lib/format";
import { localDay, zonedParts, zonedToUtc } from "@/lib/time";
import { Avatar, Badge, EmptyState, Stars } from "@/components/ui";
import { BalanceBar, EarningsChart, type MonthPoint } from "@/components/dashboard-charts";

const STATUS_ALERT: Partial<Record<TeacherStatus, { title: string; text: string; tone: "amber" | "blue" | "red" }>> = {
  DRAFT: {
    title: "Tu perfil está en borrador",
    text: "Completá tu perfil y tus materias, cargá tus servicios con precios y tu agenda, y envialo a revisión. Cuando sea aprobado, los alumnos te van a poder reservar.",
    tone: "amber",
  },
  SUBMITTED: {
    title: "Perfil enviado a revisión",
    text: "Recibimos tu perfil. Nuestro equipo lo revisará pronto y te avisaremos por notificación.",
    tone: "blue",
  },
  IN_REVIEW: {
    title: "Tu perfil está siendo revisado",
    text: "Un moderador está revisando tu perfil. Ya podés cargar tus servicios y tu agenda: se publicarán apenas te aprobemos.",
    tone: "blue",
  },
  REJECTED: {
    title: "Tu perfil fue rechazado",
    text: "Revisá las observaciones, corregí tu perfil y volvé a enviarlo a revisión.",
    tone: "red",
  },
  NEEDS_UPDATE: {
    title: "Tu perfil necesita una actualización",
    text: "El equipo de AulaLive te pidió cambios. Actualizá tu perfil y reenvialo a revisión.",
    tone: "amber",
  },
  SUSPENDED: {
    title: "Tu cuenta de profesor está suspendida",
    text: "No podés publicar servicios ni recibir reservas. Contactá a soporte para más información.",
    tone: "red",
  },
};

const ALERT_CLS = {
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  blue: "border-blue-200 bg-blue-50 text-blue-900",
  red: "border-rose-200 bg-rose-50 text-rose-900",
};

/** Colores de la barra de saldo (validados para daltonismo; siempre con leyenda y montos). */
const BAL_COLORS = { available: "#00b894", pending: "#f2a600", requested: "#3a51e6" };

const MONTHS = 6;

function sameDay(a: { year: number; month: number; day: number }, b: { year: number; month: number; day: number }) {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function dayLabel(d: Date, now: Date) {
  const p = zonedParts(d);
  if (sameDay(p, localDay(now, 0))) return "Hoy";
  if (sameDay(p, localDay(now, 1))) return "Mañana";
  return fmtWeekday(d);
}

function dayShort(d: Date, now: Date) {
  const label = dayLabel(d, now);
  if (label === "Hoy" || label === "Mañana") return label;
  return new Intl.DateTimeFormat("es-PY", { timeZone: TZ, weekday: "short", day: "numeric" }).format(d).replace(".", "");
}

function greeting(now: Date) {
  const h = zonedParts(now).hour;
  if (h < 12) return "¡Buen día";
  if (h < 19) return "¡Buenas tardes";
  return "¡Buenas noches";
}

function timeAgo(d: Date, now: Date) {
  const min = Math.round((now.getTime() - d.getTime()) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return `hace ${days} día${days === 1 ? "" : "s"}`;
  return new Intl.DateTimeFormat("es-PY", { timeZone: TZ, day: "numeric", month: "short" }).format(d);
}

export default async function TeacherDashboard() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({
    where: { userId: user.id },
    include: {
      bankAccount: true,
      subjects: { select: { id: true } },
      _count: { select: { services: { where: { active: true } }, availability: true } },
    },
  });
  if (!teacher) {
    return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte para habilitar tu cuenta de profesor." />;
  }

  await releaseDueFunds(teacher.id);
  const now = new Date();
  const today = localDay(now, 0);
  const dayStart = zonedToUtc(today.year, today.month, today.day, 0);
  const dayEnd = zonedToUtc(today.year, today.month, today.day, 1440);
  const weekEnd = zonedToUtc(today.year, today.month, today.day + 7, 0);
  const nowParts = zonedParts(now);

  // Meses de la serie (el último es el actual), en hora de Asunción.
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(nowParts.year, nowParts.month - 1 - (MONTHS - 1 - i), 1));
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    return { year, month, start: zonedToUtc(year, month, 1, 0) };
  });
  const rangeStart = months[0].start;

  const [
    balances, settings, todayCount, settlements, completed, upcoming, weekBookings, students, totals, sales, reviews,
  ] = await Promise.all([
    teacherBalances(teacher.id),
    getSettings(),
    db.booking.count({
      where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] }, startAt: { gte: dayStart, lt: dayEnd } },
    }),
    db.ledgerEntry.findMany({
      where: { teacherId: teacher.id, account: "TEACHER_PENDING", journalType: "CLASS_SETTLEMENT", amount: { gt: 0 }, createdAt: { gte: rangeStart } },
      select: { amount: true, createdAt: true, booking: { select: { service: { select: { subject: { select: { name: true, color: true } } } } } } },
    }),
    db.booking.findMany({
      where: { teacherId: teacher.id, status: "COMPLETED", completedAt: { gte: rangeStart } },
      select: { completedAt: true },
    }),
    db.booking.findMany({
      where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS"] }, endAt: { gt: now } },
      orderBy: { startAt: "asc" },
      take: 5,
      include: {
        service: { include: { subject: true } },
        attendees: { where: { status: "PAID" }, include: { student: { select: { name: true, avatarUrl: true } } } },
      },
    }),
    db.booking.findMany({
      where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] }, startAt: { gte: dayStart, lt: weekEnd } },
      select: { startAt: true },
    }),
    db.bookingAttendee.groupBy({ by: ["studentId"], where: { status: "PAID", booking: { teacherId: teacher.id } }, _count: { _all: true } }),
    db.booking.findMany({ where: { teacherId: teacher.id, status: "COMPLETED" }, select: { startAt: true, endAt: true } }),
    db.paymentOrder.findMany({
      where: { status: "PAID", booking: { teacherId: teacher.id } },
      orderBy: { paidAt: "desc" },
      take: 5,
      select: {
        id: true, amount: true, paidAt: true, createdAt: true,
        student: { select: { name: true, avatarUrl: true } },
        booking: { select: { title: true, startAt: true } },
      },
    }),
    db.review.findMany({
      where: { teacherId: teacher.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { student: { select: { name: true, avatarUrl: true } } },
    }),
  ]);

  // ── Series por mes ──
  const monthIndex = (d: Date) => {
    const p = zonedParts(d);
    return months.findIndex((m) => m.year === p.year && m.month === p.month);
  };
  const earningsBy = new Array<number>(MONTHS).fill(0);
  const classesBy = new Array<number>(MONTHS).fill(0);
  const bySubject = new Map<string, { name: string; color: string; amount: number }>();
  for (const e of settlements) {
    const i = monthIndex(e.createdAt);
    if (i >= 0) earningsBy[i] += e.amount;
    const s = e.booking?.service.subject;
    const key = s?.name ?? "Otras";
    const cur = bySubject.get(key) ?? { name: key, color: s?.color ?? "#94a3b8", amount: 0 };
    cur.amount += e.amount;
    bySubject.set(key, cur);
  }
  for (const b of completed) {
    if (!b.completedAt) continue;
    const i = monthIndex(b.completedAt);
    if (i >= 0) classesBy[i] += 1;
  }
  const monthFmt = new Intl.DateTimeFormat("es-PY", { month: "short", timeZone: "UTC" });
  const monthLong = new Intl.DateTimeFormat("es-PY", { month: "long", year: "numeric", timeZone: "UTC" });
  const series: MonthPoint[] = months.map((m, i) => {
    const d = new Date(Date.UTC(m.year, m.month - 1, 15));
    return {
      key: `${m.year}-${m.month}`,
      label: monthFmt.format(d).replace(".", ""),
      long: monthLong.format(d),
      earnings: earningsBy[i],
      classes: classesBy[i],
    };
  });
  const earnings = earningsBy[MONTHS - 1];
  const prevEarnings = earningsBy[MONTHS - 2];
  const delta = prevEarnings > 0 ? Math.round(((earnings - prevEarnings) / prevEarnings) * 100) : null;
  const monthClasses = classesBy[MONTHS - 1];
  const subjects = [...bySubject.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const subjectMax = Math.max(1, ...subjects.map((s) => s.amount));

  // ── Rendimiento ──
  const totalStudents = students.length;
  const repeatStudents = students.filter((s) => s._count._all > 1).length;
  const hoursTaught = Math.round(totals.reduce((a, b) => a + (b.endAt.getTime() - b.startAt.getTime()), 0) / 3_600_000);

  // ── Próximos 7 días ──
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = localDay(now, i);
    const count = weekBookings.filter((b) => sameDay(zonedParts(b.startAt), d)).length;
    const date = new Date(Date.UTC(d.year, d.month - 1, d.day, 12));
    return {
      key: `${d.month}-${d.day}`,
      wd: i === 0 ? "Hoy" : new Intl.DateTimeFormat("es-PY", { weekday: "short", timeZone: "UTC" }).format(date).replace(".", ""),
      day: d.day,
      count,
    };
  });
  const todayLeft = upcoming.filter((b) => b.startAt < dayEnd).length;

  // ── Perfil completo ──
  const checklist = [
    { label: "Foto de perfil", ok: !!user.avatarUrl, href: "/panel/profesor/perfil" },
    { label: "Titular y biografía", ok: teacher.headline.trim().length >= 10 && teacher.bio.trim().length >= 80, href: "/panel/profesor/perfil" },
    { label: "Materias que enseñás", ok: teacher.subjects.length > 0, href: "/panel/profesor/perfil" },
    { label: "Servicios con precio", ok: teacher._count.services > 0, href: "/panel/profesor/servicios" },
    { label: "Disponibilidad semanal", ok: teacher._count.availability > 0, href: "/panel/profesor/agenda" },
    { label: "Cuenta bancaria", ok: !!teacher.bankAccount, href: "/panel/profesor/perfil#banco" },
  ];
  const doneCount = checklist.filter((c) => c.ok).length;
  const profilePct = Math.round((doneCount / checklist.length) * 100);

  const alert = teacher.status !== "APPROVED" ? STATUS_ALERT[teacher.status] : undefined;
  const earlyMs = settings.classroomEarlyMinutes * 60000;
  const firstName = user.name.split(" ")[0];
  const teacherPct = 100 - settings.commissionPct;

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">Panel del profesor</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.7rem]">{greeting(now)}, {firstName}! 👋</h1>
          <p className="mt-1 text-sm text-slate-500">
            {todayLeft > 0
              ? `Hoy tenés ${todayLeft} clase${todayLeft === 1 ? "" : "s"} por dar. ¡Éxitos!`
              : todayCount > 0
                ? "Ya diste tus clases de hoy. ¡Excelente trabajo!"
                : upcoming[0]
                  ? `Tu próxima clase: ${dayLabel(upcoming[0].startAt, now).toLowerCase()} a las ${fmtTime(upcoming[0].startAt)}.`
                  : "Este es el resumen de tus clases y ganancias."}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/panel/profesor/agenda" className="btn btn-outline btn-sm"><CalendarDays className="h-4 w-4" /> Mi agenda</Link>
          <Link href="/panel/profesor/clases" className="btn btn-primary btn-sm"><Video className="h-4 w-4" /> Mis clases</Link>
        </div>
      </div>

      {alert && (
        <div className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${ALERT_CLS[alert.tone]}`}>
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">{alert.title}</p>
            <p className="text-sm opacity-90">{alert.text}</p>
            {teacher.reviewNote && ["REJECTED", "NEEDS_UPDATE", "SUSPENDED"].includes(teacher.status) && (
              <p className="mt-2 rounded-lg bg-white/70 px-3 py-2 text-sm"><span className="font-semibold">Observación del equipo:</span> {teacher.reviewNote}</p>
            )}
          </div>
          {teacher.status !== "SUSPENDED" && (
            <Link href="/panel/profesor/perfil" className="btn btn-primary btn-sm shrink-0">
              {["SUBMITTED", "IN_REVIEW"].includes(teacher.status) ? "Ver mi perfil" : "Completar perfil"} <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}

      {/* Tarjetas de resumen */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Clases hoy"
          value={String(todayCount)}
          hint={`${monthClasses} completada${monthClasses === 1 ? "" : "s"} este mes`}
          icon={<CalendarCheck className="h-5 w-5" />}
          gradient="from-brand-700 via-brand-600 to-brand-400"
          href="/panel/profesor/clases"
        />
        <KpiCard
          label="Ganancias del mes"
          value={gs(earnings)}
          hint={`Tu ${teacherPct}% de clases completadas`}
          delta={delta}
          icon={<TrendingUp className="h-5 w-5" />}
          gradient="from-electric-600 via-electric-500 to-sky-400"
          href="/panel/profesor/billetera"
        />
        <KpiCard
          label="Saldo disponible"
          value={gs(balances.available)}
          hint={balances.pending > 0 ? `${gs(balances.pending)} por liberar` : "Listo para retirar"}
          icon={<Wallet className="h-5 w-5" />}
          gradient="from-emerald-600 via-emerald-500 to-teal-400"
          href="/panel/profesor/billetera"
        />
        <KpiCard
          label="Calificación"
          value={teacher.ratingCount > 0 ? teacher.ratingAvg.toFixed(1) : "—"}
          hint={teacher.ratingCount > 0 ? `${teacher.ratingCount} reseña${teacher.ratingCount === 1 ? "" : "s"}` : "Aún sin reseñas"}
          extra={teacher.ratingCount > 0 ? <Stars value={teacher.ratingAvg} className="text-white [&_svg]:h-3 [&_svg]:w-3" /> : undefined}
          icon={<Star className="h-5 w-5" />}
          gradient="from-fuchsia-600 via-pink-500 to-rose-400"
        />
      </div>

      {/* Ganancias + saldo */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="card p-5 sm:p-6 xl:col-span-2">
          <SectionTitle icon={<TrendingUp className="h-5 w-5" />} title="Evolución de tus ganancias" action={<Link href="/panel/profesor/billetera" className="text-sm font-semibold text-brand-600 hover:underline">Ver detalle</Link>} />
          <div className="mt-4">
            <EarningsChart data={series} />
          </div>
        </section>

        <section className="card flex flex-col p-5 sm:p-6">
          <SectionTitle icon={<Wallet className="h-5 w-5" />} title="Tu saldo" />
          <div className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 via-brand-900 to-brand-700 p-5 text-white shadow-lg shadow-brand-900/25">
            <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" aria-hidden />
            <div className="absolute -bottom-12 right-10 h-28 w-28 rounded-full bg-electric-500/20 blur-xl" aria-hidden />
            <p className="relative text-xs font-semibold text-white/70">Disponible para retirar</p>
            <p className="relative mt-1 text-3xl font-bold tracking-tight">{gs(balances.available)}</p>
            <p className="relative mt-2 text-xs text-white/70">Ya cobraste en total: <span className="font-semibold text-white">{gs(balances.paidOut)}</span></p>
          </div>
          <div className="mt-5">
            <BalanceBar
              segments={[
                { label: "Disponible", value: balances.available, color: BAL_COLORS.available, hint: "Podés retirarlo ahora" },
                { label: "Por liberar", value: balances.pending, color: BAL_COLORS.pending, hint: `Se libera ${settings.releaseHours} h después de la clase` },
                { label: "En retiro", value: balances.requested, color: BAL_COLORS.requested, hint: "Solicitudes en proceso" },
              ]}
            />
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3 text-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm"><Landmark className="h-4.5 w-4.5" /></span>
            {teacher.bankAccount ? (
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-navy-900">{teacher.bankAccount.bank} · ****{teacher.bankAccount.accountNumber.slice(-4)}</p>
                <p className="text-xs text-slate-500">{teacher.bankAccount.verifiedAt ? "Cuenta verificada" : "Pendiente de verificación"}</p>
              </div>
            ) : (
              <p className="flex-1 text-slate-500">
                Cargá tu cuenta bancaria <Link href="/panel/profesor/perfil#banco" className="font-semibold text-brand-600 hover:underline">acá</Link>.
              </p>
            )}
            {teacher.bankAccount?.verifiedAt && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />}
          </div>
          <Link href="/panel/profesor/billetera" className="btn btn-primary mt-4 w-full">
            Solicitar retiro <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="mt-2 text-center text-xs text-slate-400">Retiro mínimo {gs(settings.minWithdrawal)}</p>
        </section>
      </div>

      {/* Próximas clases + materias */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="card p-5 sm:p-6 xl:col-span-2">
          <SectionTitle icon={<CalendarDays className="h-5 w-5" />} title="Mi calendario" action={<Link href="/panel/profesor/clases" className="text-sm font-semibold text-brand-600 hover:underline">Ver todas</Link>} />

          {/* Próximos 7 días */}
          <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="Clases en los próximos 7 días">
            {week.map((d, i) => (
              <div
                key={d.key}
                className={`flex flex-col items-center rounded-2xl px-1 py-2.5 text-center transition ${
                  i === 0 ? "bg-brand-gradient text-white shadow-md shadow-brand-900/20" : d.count > 0 ? "bg-brand-50 text-navy-900" : "bg-slate-50 text-slate-500"
                }`}
              >
                <span className={`text-[10px] font-semibold uppercase ${i === 0 ? "text-white/80" : "text-slate-400"}`}>{d.wd}</span>
                <span className="text-lg font-bold leading-tight">{d.day}</span>
                <span className="mt-1 flex h-4 items-center gap-0.5" aria-label={`${d.count} clases`}>
                  {d.count === 0 ? (
                    <span className={`h-1 w-1 rounded-full ${i === 0 ? "bg-white/40" : "bg-slate-300"}`} />
                  ) : d.count <= 3 ? (
                    Array.from({ length: d.count }, (_, k) => <span key={k} className={`h-1.5 w-1.5 rounded-full ${i === 0 ? "bg-white" : "bg-brand-500"}`} />)
                  ) : (
                    <span className={`text-[10px] font-bold ${i === 0 ? "text-white" : "text-brand-700"}`}>{d.count}</span>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5">
            {upcoming.length === 0 ? (
              <EmptyState
                title="No tenés clases próximas"
                text={teacher.status === "APPROVED" ? "Revisá tu disponibilidad semanal y sumá clases grupales para recibir más reservas." : "Cuando tu perfil sea aprobado vas a poder recibir reservas."}
                action={<Link href="/panel/profesor/agenda" className="btn btn-outline btn-sm">Configurar agenda</Link>}
              />
            ) : (
              <ul className="space-y-3">
                {upcoming.map((b) => {
                  const open = b.startAt.getTime() - earlyMs <= now.getTime();
                  const live = b.startAt <= now;
                  return (
                    <li key={b.id} className="group flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 transition hover:border-brand-200 hover:shadow-md hover:shadow-brand-900/5 sm:flex-row sm:items-center">
                      <div className="flex w-full items-center gap-3 sm:w-auto sm:flex-1">
                        <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-xl text-center" style={{ background: `${b.service.subject.color}14` }}>
                          <span className="text-[10px] font-semibold uppercase" style={{ color: b.service.subject.color }}>{dayShort(b.startAt, now)}</span>
                          <span className="text-sm font-bold text-navy-900">{fmtTime(b.startAt)}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-navy-900">{b.title}</p>
                          <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {fmtTime(b.startAt)}–{fmtTime(b.endAt)}</span>
                            <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: b.service.subject.color }} /> {b.service.subject.name}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:justify-end">
                        {b.modality === "GROUP" ? (
                          <Badge tone="blue"><Users className="h-3 w-3" /> {b.attendees.length}/{b.maxSeats}</Badge>
                        ) : b.attendees[0] ? (
                          <span className="flex items-center gap-2 text-xs text-slate-600">
                            <Avatar name={b.attendees[0].student.name} src={b.attendees[0].student.avatarUrl} size={26} />
                            <span className="hidden md:inline">{b.attendees[0].student.name.split(" ")[0]}</span>
                          </span>
                        ) : null}
                        {live && <Badge tone="red"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-rose-500" /> En vivo</Badge>}
                        <Link href={`/aula/${b.id}`} className={`btn btn-sm ml-auto sm:ml-0 ${open ? "btn-primary" : "btn-outline"}`}>
                          <Video className="h-4 w-4" /> Entrar al aula
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <SectionTitle icon={<BookOpen className="h-5 w-5" />} title="Ingresos por materia" />
            <p className="mt-1 text-xs text-slate-500">Últimos {MONTHS} meses</p>
            {subjects.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Cuando completes clases vas a ver acá qué materia te deja más.</p>
            ) : (
              <ul className="mt-4 space-y-3.5">
                {subjects.map((s) => (
                  <li key={s.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-medium text-slate-700">{s.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-navy-900">{gs(s.amount)}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-gradient-to-r from-brand-600 to-electric-500" style={{ width: `${Math.max(4, (s.amount / subjectMax) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <SectionTitle icon={<GraduationCap className="h-5 w-5" />} title="Tu rendimiento" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <MiniStat icon={<Users className="h-4 w-4" />} label="Alumnos" value={String(totalStudents)} tone="bg-brand-50 text-brand-600" />
              <MiniStat icon={<Repeat className="h-4 w-4" />} label="Volvieron" value={totalStudents ? `${Math.round((repeatStudents / totalStudents) * 100)}%` : "—"} tone="bg-emerald-50 text-emerald-600" />
              <MiniStat icon={<CalendarCheck className="h-4 w-4" />} label="Clases dadas" value={String(totals.length)} tone="bg-sky-50 text-sky-600" />
              <MiniStat icon={<Timer className="h-4 w-4" />} label="Horas" value={String(hoursTaught)} tone="bg-amber-50 text-amber-600" />
            </div>
          </section>
        </div>
      </div>

      {/* Ventas, reseñas y perfil */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <section className="card p-5 sm:p-6">
          <SectionTitle icon={<Receipt className="h-5 w-5" />} title="Últimas ventas" />
          {sales.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Cuando un alumno pague una clase te avisamos y aparece acá.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {sales.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={s.student.name} src={s.student.avatarUrl} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-navy-900">{s.student.name}</p>
                    <p className="truncate text-xs text-slate-500">{s.booking.title}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums text-emerald-600">+{gs(splitAmount(s.amount, settings.commissionPct).teacher)}</p>
                    <p className="text-[11px] text-slate-400">{timeAgo(s.paidAt ?? s.createdAt, now)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <SectionTitle
            icon={<MessageSquareQuote className="h-5 w-5" />}
            title="Reseñas recientes"
            action={<Link href={`/profesor/${teacher.slug}#resenas`} className="text-sm font-semibold text-brand-600 hover:underline">Ver perfil</Link>}
          />
          {reviews.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Tus alumnos pueden calificarte al terminar cada clase.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-2xl bg-slate-50/80 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={r.student.name} src={r.student.avatarUrl} size={28} />
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-navy-900">{r.student.name}</p>
                    <Stars value={r.rating} />
                  </div>
                  {r.comment && <p className="mt-2 line-clamp-2 text-sm text-slate-600">“{r.comment}”</p>}
                  <p className="mt-1 text-[11px] text-slate-400">{timeAgo(r.createdAt, now)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 sm:p-6 lg:col-span-2 xl:col-span-1">
          <SectionTitle icon={<Sparkles className="h-5 w-5" />} title="Tu perfil" />
          <div className="mt-4 flex items-center gap-4">
            <ProgressRing pct={profilePct} />
            <div>
              <p className="font-semibold text-navy-900">{profilePct === 100 ? "¡Perfil completo!" : "Completá tu perfil"}</p>
              <p className="text-xs text-slate-500">
                {profilePct === 100 ? "Los perfiles completos reciben más reservas." : `${doneCount} de ${checklist.length} pasos listos`}
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-1">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition hover:bg-slate-50">
                  {c.ok ? <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500" /> : <Circle className="h-4.5 w-4.5 shrink-0 text-slate-300" />}
                  <span className={`flex-1 ${c.ok ? "text-slate-500" : "font-medium text-navy-900"}`}>{c.label}</span>
                  {!c.ok && <ArrowRight className="h-3.5 w-3.5 text-brand-600" />}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <Link href={`/profesor/${teacher.slug}`} className="btn btn-outline btn-sm flex-1">Perfil público</Link>
            <Link href="/panel/profesor/servicios" className="btn btn-primary btn-sm flex-1">Mis servicios</Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-2.5 text-base font-bold text-navy-900 sm:text-lg">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
        {title}
      </h2>
      {action && <div className="shrink-0 whitespace-nowrap">{action}</div>}
    </div>
  );
}

function KpiCard({
  label, value, hint, icon, gradient, href, delta, extra,
}: { label: string; value: string; hint?: string; icon: ReactNode; gradient: string; href?: string; delta?: number | null; extra?: ReactNode }) {
  const body = (
    <div className={`relative h-full overflow-hidden rounded-2xl bg-gradient-to-br ${gradient} p-4 text-white shadow-lg shadow-brand-900/10 sm:p-5`}>
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10" aria-hidden />
      <div className="absolute -bottom-10 -left-6 h-24 w-24 rounded-full bg-white/5" aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white/80">{label}</p>
          <p className="mt-1 truncate text-lg font-bold tracking-tight sm:text-2xl">{value}</p>
        </div>
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur sm:flex">{icon}</span>
      </div>
      <div className="relative mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/85 sm:text-xs">
        {delta !== undefined && delta !== null && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 font-semibold" title="Comparado con el mes anterior">
            {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {delta >= 0 ? "+" : ""}{delta}%
          </span>
        )}
        {extra}
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block transition hover:-translate-y-0.5">{body}</Link> : body;
}

function MiniStat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-100 p-3">
      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
      <p className="mt-2 text-xl font-bold tabular-nums text-navy-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="#eef2ff" strokeWidth="7" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={pct === 100 ? "#10b981" : "#2639cc"} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-navy-900">{pct}%</span>
    </div>
  );
}
