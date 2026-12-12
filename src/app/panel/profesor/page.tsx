import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle, ArrowRight, Banknote, CalendarCheck, CalendarDays, Clock, Landmark, Sparkles, Star, TrendingUp, Users, Video, Wallet,
} from "lucide-react";
import type { TeacherStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { releaseDueFunds, teacherBalances } from "@/lib/ledger";
import { getSettings } from "@/lib/settings";
import { TZ, fmtTime, fmtWeekday, gs } from "@/lib/format";
import { localDay, zonedParts, zonedToUtc } from "@/lib/time";
import { Avatar, Badge, EmptyState, Stars } from "@/components/ui";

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
    text: "Un moderador está revisando tu perfil. Mientras tanto no podés publicar servicios ni recibir reservas.",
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

function dayLabel(d: Date, now: Date) {
  const p = zonedParts(d);
  const today = localDay(now, 0);
  const tomorrow = localDay(now, 1);
  if (p.year === today.year && p.month === today.month && p.day === today.day) return "Hoy";
  if (p.year === tomorrow.year && p.month === tomorrow.month && p.day === tomorrow.day) return "Mañana";
  return fmtWeekday(d);
}

export default async function TeacherDashboard() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id }, include: { bankAccount: true } });
  if (!teacher) {
    return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte para habilitar tu cuenta de profesor." />;
  }

  await releaseDueFunds(teacher.id);
  const now = new Date();
  const today = localDay(now, 0);
  const dayStart = zonedToUtc(today.year, today.month, today.day, 0);
  const dayEnd = zonedToUtc(today.year, today.month, today.day, 1440);
  const nowParts = zonedParts(now);
  const monthStart = zonedToUtc(nowParts.year, nowParts.month, 1, 0);

  const [balances, settings, todayCount, monthEarnings, upcoming, monthClasses] = await Promise.all([
    teacherBalances(teacher.id),
    getSettings(),
    db.booking.count({
      where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] }, startAt: { gte: dayStart, lt: dayEnd } },
    }),
    db.ledgerEntry.aggregate({
      where: { teacherId: teacher.id, account: "TEACHER_PENDING", journalType: "CLASS_SETTLEMENT", amount: { gt: 0 }, createdAt: { gte: monthStart } },
      _sum: { amount: true },
    }),
    db.booking.findMany({
      where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS"] }, endAt: { gt: now } },
      orderBy: { startAt: "asc" },
      take: 6,
      include: {
        service: { include: { subject: true } },
        attendees: { where: { status: "PAID" }, include: { student: { select: { name: true, avatarUrl: true } } } },
      },
    }),
    db.booking.count({ where: { teacherId: teacher.id, status: "COMPLETED", completedAt: { gte: monthStart } } }),
  ]);

  const earnings = monthEarnings._sum.amount ?? 0;
  const alert = teacher.status !== "APPROVED" ? STATUS_ALERT[teacher.status] : undefined;
  const earlyMs = settings.classroomEarlyMinutes * 60000;
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">¡Hola, {firstName}!</h1>
          <p className="mt-1 text-sm text-slate-500">Este es el resumen de tus clases y ganancias.</p>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GradientStat
          label="Clases hoy"
          value={String(todayCount)}
          hint={`${monthClasses} completada${monthClasses === 1 ? "" : "s"} este mes`}
          icon={<CalendarCheck className="h-5 w-5" />}
          gradient="from-brand-600 to-brand-400"
          href="/panel/profesor/clases"
        />
        <GradientStat
          label="Ganancias del mes"
          value={gs(earnings)}
          hint={`Tu ${100 - settings.commissionPct}% de clases completadas`}
          icon={<TrendingUp className="h-5 w-5" />}
          gradient="from-electric-600 to-sky-400"
          href="/panel/profesor/billetera"
        />
        <GradientStat
          label="Saldo disponible"
          value={gs(balances.available)}
          hint={balances.pending > 0 ? `${gs(balances.pending)} pendiente de liberar` : "Listo para retirar"}
          icon={<Wallet className="h-5 w-5" />}
          gradient="from-emerald-600 to-teal-400"
          href="/panel/profesor/billetera"
        />
        <GradientStat
          label="Calificación"
          value={teacher.ratingCount > 0 ? teacher.ratingAvg.toFixed(1) : "—"}
          hint={teacher.ratingCount > 0 ? `${teacher.ratingCount} reseña${teacher.ratingCount === 1 ? "" : "s"}` : "Aún sin reseñas"}
          icon={<Star className="h-5 w-5" />}
          gradient="from-fuchsia-600 to-pink-400"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Mi calendario */}
        <section className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><CalendarDays className="h-5 w-5 text-brand-600" /> Mi calendario</h2>
            <Link href="/panel/profesor/clases" className="text-sm font-semibold text-brand-600 hover:underline">Ver todas</Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState
              title="No tenés clases próximas"
              text={teacher.status === "APPROVED" ? "Revisá tu disponibilidad semanal para que los alumnos puedan reservar." : "Cuando tu perfil sea aprobado vas a poder recibir reservas."}
              action={<Link href="/panel/profesor/agenda" className="btn btn-outline btn-sm">Configurar agenda</Link>}
            />
          ) : (
            <ul className="space-y-3">
              {upcoming.map((b) => {
                const open = b.startAt.getTime() - earlyMs <= now.getTime();
                const live = b.startAt <= now;
                return (
                  <li key={b.id} className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
                    <div className="flex w-full items-center gap-3 sm:w-auto">
                      <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-white text-center shadow-sm">
                        <span className="text-[10px] font-semibold uppercase text-brand-600">{dayShort(b.startAt, now)}</span>
                        <span className="text-sm font-bold text-navy-900">{fmtTime(b.startAt)}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-navy-900">{b.title}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span>{dayLabel(b.startAt, now)}</span>
                          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {fmtTime(b.startAt)}–{fmtTime(b.endAt)}</span>
                          <span>{b.service.subject.name}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-1 items-center gap-2 sm:justify-end">
                      {b.modality === "GROUP" ? (
                        <Badge tone="blue"><Users className="h-3 w-3" /> {b.attendees.length}/{b.maxSeats}</Badge>
                      ) : b.attendees[0] ? (
                        <span className="flex items-center gap-2 text-xs text-slate-600">
                          <Avatar name={b.attendees[0].student.name} src={b.attendees[0].student.avatarUrl} size={26} />
                          <span className="hidden md:inline">{b.attendees[0].student.name}</span>
                        </span>
                      ) : null}
                      {live && <Badge tone="red"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-rose-500" /> En vivo</Badge>}
                      <Link href={`/aula/${b.id}`} className={`btn btn-sm ${open ? "btn-primary" : "btn-outline"}`}>
                        <Video className="h-4 w-4" /> Entrar al aula
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Solicitud de retiro */}
        <section className="card flex flex-col p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Banknote className="h-5 w-5 text-brand-600" /> Solicitud de retiro</h2>
          <div className="mt-4 rounded-2xl bg-brand-gradient p-5 text-white shadow-lg shadow-brand-900/20">
            <p className="text-xs font-semibold text-white/80">Saldo disponible</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{gs(balances.available)}</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80">
              <span>Pendiente: {gs(balances.pending)}</span>
              {balances.requested > 0 && <span>En retiro: {gs(balances.requested)}</span>}
            </div>
          </div>
          <div className="mt-4 flex-1 rounded-2xl border border-slate-100 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><Landmark className="h-4 w-4" /> Cuenta de destino</p>
            {teacher.bankAccount ? (
              <div className="mt-2 text-sm">
                <p className="font-semibold text-navy-900">{teacher.bankAccount.bank}</p>
                <p className="text-slate-600">{teacher.bankAccount.accountType} · ****{teacher.bankAccount.accountNumber.slice(-4)}</p>
                {teacher.bankAccount.alias && <p className="text-slate-600">Alias: <span className="font-medium">{teacher.bankAccount.alias}</span></p>}
                <div className="mt-2">
                  {teacher.bankAccount.verifiedAt ? <Badge tone="green">Verificada</Badge> : <Badge tone="amber">Pendiente de verificación</Badge>}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                Todavía no cargaste tu cuenta bancaria. <Link href="/panel/profesor/perfil#banco" className="font-semibold text-brand-600 hover:underline">Cargala acá</Link>.
              </p>
            )}
          </div>
          <Link href="/panel/profesor/billetera" className="btn btn-primary mt-4 w-full">
            Solicitar retiro <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="mt-2 text-center text-xs text-slate-400">Retiro mínimo {gs(settings.minWithdrawal)}</p>
        </section>
      </div>

      {/* Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-brand-700 via-brand-600 to-electric-500 p-6 text-white shadow-xl shadow-brand-900/20 sm:p-8">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-16 right-24 h-48 w-48 rounded-full bg-white/5" aria-hidden />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Sparkles className="h-6 w-6" /></span>
            <div>
              <p className="text-xl font-bold">¡Seguí enseñando y compartiendo tu conocimiento!</p>
              <p className="mt-1 max-w-xl text-sm text-white/80">
                Mantené tu agenda actualizada y sumá clases grupales para llegar a más alumnos de todo el Paraguay.
              </p>
              {teacher.ratingCount > 0 && (
                <p className="mt-2 flex items-center gap-2 text-sm text-white/90">
                  <Stars value={teacher.ratingAvg} /> {teacher.ratingAvg.toFixed(1)} de promedio
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/profesor/${teacher.slug}`} className="btn btn-sm bg-white/15 text-white hover:bg-white/25">Ver mi perfil público</Link>
            <Link href="/panel/profesor/servicios" className="btn btn-sm bg-white text-brand-700 hover:bg-brand-50">Mis servicios</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function GradientStat({
  label, value, hint, icon, gradient, href,
}: { label: string; value: string; hint?: string; icon: ReactNode; gradient: string; href?: string }) {
  const body = (
    <div className={`relative h-full overflow-hidden rounded-2xl bg-gradient-to-br ${gradient} p-5 text-white shadow-lg shadow-brand-900/10`}>
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10" aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white/80">{label}</p>
          <p className="mt-1 truncate text-2xl font-bold tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-xs text-white/80">{hint}</p>}
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">{icon}</span>
      </div>
    </div>
  );
  return href ? <Link href={href} className="block transition hover:-translate-y-0.5">{body}</Link> : body;
}

function dayShort(d: Date, now: Date) {
  const label = dayLabel(d, now);
  if (label === "Hoy" || label === "Mañana") return label;
  return new Intl.DateTimeFormat("es-PY", { timeZone: TZ, weekday: "short", day: "numeric" }).format(d).replace(".", "");
}
