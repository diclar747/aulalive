import type { Metadata } from "next";
import { CalendarDays, Clock, Users } from "lucide-react";
import { db } from "@/lib/db";
import { expireStaleHolds } from "@/lib/bookings";
import { fmtDateTime, gs } from "@/lib/format";
import { Avatar, EmptyState, SubjectIcon } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { joinGroupClass } from "@/app/actions/booking";
import { abs, ldJson, OG_BASE } from "@/lib/seo";
import { ModalityCompare } from "@/components/modality-compare";
import { CLASS_MINUTES, GROUP_DISCOUNT_PCT } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Clases grupales y talleres online en Paraguay",
  description: "Clases grupales online en vivo 50% más económicas: talleres de matemáticas, inglés, programación, preparación para el ingreso y más, con profesores verificados de Paraguay. Cupos limitados, pago en guaraníes.",
  keywords: ["clases grupales online", "talleres online Paraguay", "cursos grupales en vivo", "curso de ingreso grupal", "clases grupales baratas", "taller online en vivo"],
  alternates: { canonical: "/clases-grupales" },
  openGraph: { ...OG_BASE, url: "/clases-grupales", title: "Clases grupales y talleres online · AulaLive" },
};
export const dynamic = "force-dynamic";

export default async function GroupClassesPage() {
  await expireStaleHolds();
  const now = new Date();
  const groups = await db.booking.findMany({
    where: {
      modality: "GROUP",
      status: "CONFIRMED",
      startAt: { gt: now },
      teacher: { status: "APPROVED", user: { status: "ACTIVE", role: "TEACHER" } },
    },
    include: {
      teacher: { include: { user: true } },
      service: { include: { subject: true } },
      attendees: { where: { OR: [{ status: "PAID" }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } }] } },
    },
    orderBy: { startAt: "asc" },
  });
  const ld = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Clases grupales online",
    itemListElement: groups.slice(0, 30).map((g, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "EducationEvent",
        name: g.title,
        description: g.service.description || `Clase grupal de ${g.service.subject.name} en vivo`,
        startDate: g.startAt.toISOString(),
        endDate: g.endAt.toISOString(),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
        location: { "@type": "VirtualLocation", url: abs(`/profesor/${g.teacher.slug}`) },
        educationalLevel: g.service.level,
        inLanguage: "es",
        organizer: { "@type": "Organization", name: "AulaLive", url: abs("/") },
        performer: { "@type": "Person", name: g.teacher.user.name, url: abs(`/profesor/${g.teacher.slug}`) },
        maximumAttendeeCapacity: g.maxSeats,
        remainingAttendeeCapacity: Math.max(0, g.maxSeats - g.attendees.length),
        offers: { "@type": "Offer", price: g.price, priceCurrency: "PYG", availability: g.maxSeats - g.attendees.length > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut", url: abs("/clases-grupales"), validFrom: g.createdAt.toISOString() },
      },
    })),
  };
  return (
    <div className="bg-surface">
      {groups.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />}
      <div className="bg-navy-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">Clases grupales</h1>
          <p className="mt-3 max-w-2xl text-lg text-brand-100">
            Aprendé junto a otros alumnos pagando el {100 - GROUP_DISCOUNT_PCT}% del precio de una clase individual. Clases de {CLASS_MINUTES} minutos, mismo enlace al aula para
            todos y cupos limitados.
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {groups.length === 0 ? (
          <EmptyState title="No hay clases grupales programadas" text="Volvé pronto: los profesores publican nuevos talleres cada semana." />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => {
              const free = g.maxSeats - g.attendees.length;
              const closed = g.enrollmentClosesAt ? g.enrollmentClosesAt < now : false;
              return (
                <div key={g.id} className="card flex flex-col p-6">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: g.service.subject.color }}>
                      <SubjectIcon icon={g.service.subject.icon} className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{g.service.subject.name} · {g.service.level}</span>
                  </div>
                  <p className="mt-3 text-lg font-bold text-navy-900">{g.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">{g.service.description}</p>
                  <div className="mt-4 flex items-center gap-2">
                    <Avatar name={g.teacher.user.name} src={g.teacher.user.avatarUrl} size={30} />
                    <span className="text-sm font-medium text-navy-900">{g.teacher.user.name}</span>
                  </div>
                  <div className="mt-4 space-y-1.5 text-sm text-slate-600">
                    <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-600" /> {fmtDateTime(g.startAt)}</p>
                    <p className="flex items-center gap-2"><Clock className="h-4 w-4 text-brand-600" /> {Math.round((g.endAt.getTime() - g.startAt.getTime()) / 60000)} min</p>
                    <p className="flex items-center gap-2"><Users className="h-4 w-4 text-brand-600" /> {g.attendees.length}/{g.maxSeats} inscriptos · mínimo {g.minSeats}</p>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-brand-gradient" style={{ width: `${(g.attendees.length / g.maxSeats) * 100}%` }} />
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-5">
                    <p className="text-xl font-bold text-navy-900">{gs(g.price)}<span className="text-xs font-medium text-slate-400"> por alumno</span></p>
                    <span className="badge bg-sky-100 px-2 py-0.5 text-xs text-sky-800">{GROUP_DISCOUNT_PCT}% menos</span>
                  </div>
                  <ActionForm action={joinGroupClass} className="mt-3">
                    <input type="hidden" name="bookingId" value={g.id} />
                    {free <= 0 || closed ? (
                      <button disabled className="btn btn-outline w-full">{closed ? "Inscripción cerrada" : "Sin cupos"}</button>
                    ) : (
                      <SubmitButton className="btn btn-primary w-full" pendingText="Reservando cupo…">Inscribirme ({free} {free === 1 ? "cupo" : "cupos"})</SubmitButton>
                    )}
                  </ActionForm>
                </div>
              );
            })}
          </div>
        )}
        <section className="mt-14">
          <h2 className="mb-2 text-2xl font-bold text-navy-900">¿Te conviene una clase grupal o individual?</h2>
          <p className="mb-6 max-w-3xl text-slate-600">
            La grupal es más económica, pero cada alumno aprende distinto: algunos van más lento y otros más avanzados, y el profesor reparte su atención. Si necesitás
            que te expliquen a tu ritmo, te recomendamos la clase individual.
          </p>
          <ModalityCompare />
        </section>
      </div>
    </div>
  );
}
