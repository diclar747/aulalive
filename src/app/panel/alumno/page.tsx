import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, Clock, Heart, Video } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtDateTime, fmtTime, fmtWeekday, gs } from "@/lib/format";
import { Avatar, EmptyState, StatCard, StatusBadge } from "@/components/ui";
import Image from "next/image";
import banner from "@/assets/photos/student-headphones.jpg";

export default async function StudentHome() {
  const user = await requireUser(["STUDENT"]);
  const now = new Date();
  const earlyMs = (await getSettings()).classroomEarlyMinutes * 60000;
  const [upcoming, completed, payments, favorites] = await Promise.all([
    db.booking.findMany({
      where: { attendees: { some: { studentId: user.id, status: "PAID" } }, status: { in: ["CONFIRMED", "IN_PROGRESS"] }, endAt: { gt: now } },
      include: { teacher: { include: { user: true } } },
      orderBy: { startAt: "asc" },
      take: 5,
    }),
    db.booking.findMany({ where: { attendees: { some: { studentId: user.id, status: "PAID" } }, status: "COMPLETED" }, select: { startAt: true, endAt: true } }),
    db.paymentOrder.findMany({ where: { studentId: user.id }, orderBy: { createdAt: "desc" }, take: 4, include: { booking: true } }),
    db.favorite.findMany({ where: { userId: user.id }, include: { teacher: { include: { user: true } } }, take: 4 }),
  ]);
  const hours = completed.reduce((a, b) => a + (b.endAt.getTime() - b.startAt.getTime()) / 3600_000, 0);
  const next = upcoming[0];
  const firstName = user.name.split(" ")[0];
  const lastPaid = payments.find((p) => p.status === "PAID");

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-navy-900 p-7 text-white sm:p-9">
        <div className="absolute inset-y-0 right-0 hidden w-1/2 sm:block">
          <Image src={banner} alt="" placeholder="blur" sizes="40vw" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-navy-900 via-navy-900/40 to-transparent" />
        </div>
        <div className="relative z-10 max-w-md">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Hola, {firstName}</h1>
          <p className="mt-1 text-lg text-brand-100">¿Qué querés aprender hoy?</p>
          <Link href="/profesores" className="btn btn-accent mt-6">Explorar profesores <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Mis clases" value={completed.length + upcoming.length} hint={`${upcoming.length} próximas`} icon={<BookOpen className="h-5 w-5" />} tone="violet" href="/panel/alumno/clases" />
        <StatCard label="Horas aprendidas" value={`${Math.round(hours)} h`} icon={<Clock className="h-5 w-5" />} tone="amber" />
        <StatCard label="Próximo turno" value={next ? `${fmtWeekday(next.startAt).split(",")[0]} ${fmtTime(next.startAt)}` : "—"} hint={next?.title} icon={<CalendarClock className="h-5 w-5" />} tone="green" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-navy-900">Mis próximas clases</h2>
            <Link href="/panel/alumno/clases" className="text-xs font-semibold text-brand-600">Ver todas →</Link>
          </div>
          <div className="mt-4 space-y-3">
            {upcoming.length === 0 && <EmptyState title="No tenés clases próximas" text="Buscá un profesor y reservá tu primera clase." action={<Link href="/profesores" className="btn btn-primary btn-sm">Buscar profesores</Link>} />}
            {upcoming.map((b) => {
              const live = b.startAt.getTime() - earlyMs <= now.getTime();
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 p-4">
                  <Avatar name={b.teacher.user.name} src={b.teacher.user.avatarUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-navy-900">{b.title}</p>
                    <p className="text-xs text-slate-500">con Prof. {b.teacher.user.name}</p>
                    <p className="mt-1 text-xs text-slate-600">{fmtDateTime(b.startAt)} – {fmtTime(b.endAt)}</p>
                  </div>
                  {live ? (
                    <Link href={`/aula/${b.id}`} className="btn btn-success btn-sm"><Video className="h-4 w-4" /> Entrar al aula</Link>
                  ) : (
                    <StatusBadge status={b.status} />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-bold text-navy-900">Mis pagos</h2>
            {lastPaid ? (
              <>
                <p className="mt-3 text-2xl font-bold text-navy-900">{gs(lastPaid.amount)}</p>
                <p className="text-xs text-slate-500">Último pago: {fmtDate(lastPaid.paidAt ?? lastPaid.createdAt)} · {lastPaid.method === "QR" ? "QR" : "Tarjeta"}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Aún no realizaste pagos.</p>
            )}
            <Link href="/panel/alumno/pagos" className="btn btn-outline btn-sm mt-4">Ver detalle →</Link>
          </section>
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold text-navy-900"><Heart className="h-4 w-4 text-rose-500" /> Favoritos</h2>
            <div className="mt-3 space-y-2">
              {favorites.length === 0 && <p className="text-sm text-slate-500">Guardá profesores para encontrarlos rápido.</p>}
              {favorites.map((f) => (
                <Link key={f.teacherId} href={`/profesor/${f.teacher.slug}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50">
                  <Avatar name={f.teacher.user.name} src={f.teacher.user.avatarUrl} size={34} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">{f.teacher.user.name}</p>
                    <p className="truncate text-xs text-slate-500">{f.teacher.headline}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
