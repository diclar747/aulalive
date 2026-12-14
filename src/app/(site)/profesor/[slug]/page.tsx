import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Briefcase, GraduationCap, Heart, Languages, MapPin, Users, Clock } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, getUser } from "@/lib/auth";
import { getAvailableSlots } from "@/lib/bookings";
import { fmtDate, fmtDateTime, gs } from "@/lib/format";
import { Avatar, Stars, SubjectIcon } from "@/components/ui";
import { BookingWidget } from "@/components/booking-widget";
import { joinGroupClass, toggleFavorite } from "@/app/actions/booking";
import { ActionForm, SubmitButton } from "@/components/form";
import { ModalityCompare } from "@/components/modality-compare";
import { CLASS_MINUTES, GROUP_DISCOUNT_PCT } from "@/lib/pricing";
import { isConsultation } from "@/lib/areas";

/** Un perfil es "profesional" (consultas) cuando todas sus áreas son de consultas. */
function consultOnly(categories: string[]) {
  return categories.length > 0 && categories.every(isConsultation);
}
import { cache } from "react";
import { abs, ldJson, ORGANIZATION_LD, OG_BASE, joinEs } from "@/lib/seo";

const load = cache(async (slug: string) =>
  db.teacherProfile.findUnique({
    where: { slug },
    include: {
      user: true,
      services: { where: { active: true }, include: { subject: true }, orderBy: { price: "asc" } },
      reviews: { include: { student: true }, orderBy: { createdAt: "desc" }, take: 8 },
      subjects: { where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true, category: true } },
    },
  }),
);

export async function generateMetadata(props: PageProps<"/profesor/[slug]">): Promise<Metadata> {
  const t = await load((await props.params).slug);
  if (!t || t.status !== "APPROVED") return { title: "Profesor", robots: { index: false, follow: false } };
  const names = [...new Set([...t.subjects.map((s) => s.name), ...t.services.map((s) => s.subject.name)])];
  const min = t.services.length ? Math.min(...t.services.map((s) => s.price)) : null;
  const what = names.length ? joinEs(names.slice(0, 3)) : "clases particulares";
  const pro = consultOnly([...t.subjects.map((x) => x.category), ...t.services.map((x) => x.subject.category)]);
  const title = `${t.user.name} — ${pro ? "Consultas de" : "Profesor de"} ${what} online${t.city ? ` en ${t.city}` : ""}`;
  const description = [
    `${t.user.name}: ${t.headline}.`,
    `Clases particulares de ${what} online y en vivo${min ? ` desde ${gs(min)}` : ""}.`,
    t.ratingCount ? `★ ${t.ratingAvg.toFixed(1)} (${t.ratingCount} reseñas).` : "",
    t.experienceYears ? `${t.experienceYears} años de experiencia.` : "",
    "Reservá tu horario en AulaLive.",
  ].filter(Boolean).join(" ").slice(0, 300);
  return {
    title,
    description,
    keywords: [...names.flatMap((n) => [`profesor de ${n.toLowerCase()}`, `clases de ${n.toLowerCase()} online`]), t.user.name, `profesor particular ${t.city || "Paraguay"}`, "clases particulares online Paraguay"],
    alternates: { canonical: `/profesor/${t.slug}` },
    openGraph: {
      ...OG_BASE,
      type: "profile",
      url: `/profesor/${t.slug}`,
      title,
      description,
      ...(t.user.avatarUrl ? { images: [{ url: t.user.avatarUrl, alt: `Foto de ${t.user.name}` }] } : {}),
    },
  };
}

export default async function TeacherProfilePage(props: PageProps<"/profesor/[slug]">) {
  const { slug } = await props.params;
  const t = await load(slug);
  if (!t) notFound();
  const user = await getUser();
  const preview = !!user && (ADMIN_ROLES.includes(user.role) || user.id === t.userId);
  if ((t.status !== "APPROVED" || t.user.status !== "ACTIVE" || t.user.role !== "TEACHER") && !preview) notFound();
  const individual = t.services.filter((s) => s.modality === "INDIVIDUAL");
  const withSlots = await Promise.all(
    individual.map(async (s) => ({
      id: s.id, title: s.title, durationMin: CLASS_MINUTES, price: s.price, level: s.level,
      slots: (await getAvailableSlots(t.id, CLASS_MINUTES, 14)).map((x) => x.startAt),
    })),
  );
  const now = new Date();
  const groups = await db.booking.findMany({
    where: { teacherId: t.id, modality: "GROUP", status: "CONFIRMED", startAt: { gt: now } },
    include: { attendees: { where: { OR: [{ status: "PAID" }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } }] } } },
    orderBy: { startAt: "asc" },
    take: 4,
  });
  const fav = user?.role === "STUDENT" ? await db.favorite.findUnique({ where: { userId_teacherId: { userId: user.id, teacherId: t.id } } }) : null;
  const subjects = [...new Map(t.services.map((s) => [s.subject.id, s.subject])).values()];
  const consult = consultOnly([...t.subjects.map((x) => x.category), ...subjects.map((x) => x.category)]);

  const url = abs(`/profesor/${t.slug}`);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": url,
        url,
        name: `${t.user.name} — ${t.headline}`,
        dateModified: t.updatedAt.toISOString(),
        mainEntity: { "@id": `${url}#persona` },
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Inicio", item: abs("/") },
            { "@type": "ListItem", position: 2, name: "Profesores", item: abs("/profesores") },
            { "@type": "ListItem", position: 3, name: t.user.name, item: url },
          ],
        },
      },
      {
        "@type": "Person",
        "@id": `${url}#persona`,
        name: t.user.name,
        jobTitle: `${consult ? "Profesional de" : "Profesor de"} ${joinEs(subjects.map((x) => x.name)) || "clases particulares"}`,
        description: t.bio || t.headline,
        ...(t.user.avatarUrl ? { image: t.user.avatarUrl.startsWith("http") ? t.user.avatarUrl : abs(t.user.avatarUrl) } : {}),
        ...(t.city ? { address: { "@type": "PostalAddress", addressLocality: t.city, addressCountry: "PY" } } : {}),
        knowsAbout: [...new Set([...t.subjects.map((x) => x.name), ...subjects.map((x) => x.name)])],
        knowsLanguage: t.languages.split(/,|\/| y /).map((x) => x.trim()).filter(Boolean),
        ...(t.education ? { alumniOf: t.education } : {}),
        worksFor: { "@id": ORGANIZATION_LD["@id"] },
        makesOffer: t.services.map((s) => ({
          "@type": "Offer",
          price: s.price,
          priceCurrency: "PYG",
          availability: "https://schema.org/InStock",
          url,
          itemOffered: {
            "@type": "Service",
            name: s.title,
            serviceType: `Clases de ${s.subject.name} online`,
            areaServed: { "@type": "Country", name: "Paraguay" },
            provider: { "@id": `${url}#persona` },
          },
        })),
      },
    ],
  };

  return (
    <div className="bg-surface">
      {t.status === "APPROVED" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />}
      {t.status !== "APPROVED" && <p className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-800">Vista previa: este perfil todavía no es público (estado: {t.status}).</p>}
      <div className="bg-gradient-to-br from-navy-900 via-brand-900 to-brand-700 text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center">
          <Avatar name={t.user.name} src={t.user.avatarUrl} size={112} className="ring-4 ring-white/20" />
          <div className="flex-1">
            <h1 className="flex items-center gap-2 text-3xl font-bold">{t.user.name} <BadgeCheck className="h-6 w-6 text-sky-300" /></h1>
            <p className="mt-1 text-brand-100">{t.headline}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/85">
              <span className="flex items-center gap-1.5"><Stars value={t.ratingAvg} /> <b>{t.ratingAvg.toFixed(1)}</b> ({t.ratingCount} reseñas)</span>
              <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {t.city}</span>
              <span className="flex items-center gap-1.5"><Languages className="h-4 w-4" /> {t.languages}</span>
              <span className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" /> {t.experienceYears} años de experiencia</span>
            </div>
          </div>
          {user?.role === "STUDENT" && (
            <form action={toggleFavorite}>
              <input type="hidden" name="teacherId" value={t.id} />
              <input type="hidden" name="back" value={`/profesor/${slug}`} />
              <button className="btn bg-white/10 text-white hover:bg-white/20">
                <Heart className={`h-4 w-4 ${fav ? "fill-rose-400 text-rose-400" : ""}`} /> {fav ? "En favoritos" : "Guardar"}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-lg font-bold text-navy-900">Sobre mí</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{t.bio}</p>
            {t.subjects.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {t.subjects.map((x) => (
                  <Link key={x.id} href={`/materias/${x.slug}`} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100">{x.name}</Link>
                ))}
              </div>
            )}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex gap-3 rounded-xl bg-slate-50 p-3">
                <GraduationCap className="h-5 w-5 shrink-0 text-brand-600" />
                <div><p className="text-xs font-semibold text-slate-500">Formación</p><p className="text-sm text-navy-900">{t.education}</p></div>
              </div>
              <div className="flex gap-3 rounded-xl bg-slate-50 p-3">
                <Users className="h-5 w-5 shrink-0 text-brand-600" />
                <div><p className="text-xs font-semibold text-slate-500">Niveles</p><p className="text-sm text-navy-900">{t.levels}</p></div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {subjects.map((s) => (
                <span key={s.id} className="badge bg-brand-50 px-3 py-1 text-brand-700"><SubjectIcon icon={s.icon} className="h-3.5 w-3.5" /> {s.name}</span>
              ))}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-bold text-navy-900">{consult ? "Consultas y tarifas" : "Clases y tarifas"}</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {t.services.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-navy-900">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      {s.subject.name} · {s.level} · {CLASS_MINUTES} min · {s.modality === "GROUP" ? `Grupal (máx. ${s.maxSeats} alumnos, ${GROUP_DISCOUNT_PCT}% más barata)` : "Individual"} · {s.language}
                    </p>
                    {s.description && <p className="mt-1 max-w-xl text-sm text-slate-600">{s.description}</p>}
                  </div>
                  <p className="text-lg font-bold text-brand-700">
                    {gs(s.price)}<span className="text-xs font-medium text-slate-400"> {s.modality === "GROUP" ? "/alumno" : "/clase"}</span>
                  </p>
                </div>
              ))}
            </div>
          </section>

          {groups.length > 0 && (
            <section className="card p-6">
              <h2 className="text-lg font-bold text-navy-900">Próximas clases grupales</h2>
              <p className="mt-1 text-sm text-slate-500">{GROUP_DISCOUNT_PCT}% más económicas por alumno. Todos los inscriptos entran con el mismo enlace al aula.</p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {groups.map((g) => {
                  const free = g.maxSeats - g.attendees.length;
                  const closed = g.enrollmentClosesAt ? g.enrollmentClosesAt < now : false;
                  return (
                    <div key={g.id} className="flex flex-col rounded-xl border border-slate-200 p-4">
                      <p className="font-semibold text-navy-900">{g.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3 w-3" /> {fmtDateTime(g.startAt)} · {CLASS_MINUTES} min</p>
                      <p className="mt-2 text-sm"><b className="text-brand-700">{gs(g.price)}</b> por alumno · {Math.max(0, free)} cupo{free === 1 ? "" : "s"} libre{free === 1 ? "" : "s"}</p>
                      {(!user || user.role === "STUDENT") && (
                        <ActionForm action={joinGroupClass} className="mt-3">
                          <input type="hidden" name="bookingId" value={g.id} />
                          {free <= 0 || closed ? (
                            <button type="button" disabled className="btn btn-outline btn-sm w-full">{closed ? "Inscripción cerrada" : "Sin cupos"}</button>
                          ) : (
                            <SubmitButton className="btn btn-outline btn-sm w-full" pendingText="Reservando cupo…">Inscribirme</SubmitButton>
                          )}
                        </ActionForm>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section id="resenas" className="card scroll-mt-24 p-6">
            <h2 className="text-lg font-bold text-navy-900">Reseñas de alumnos</h2>
            {t.reviews.length === 0 && <p className="mt-2 text-sm text-slate-500">Todavía no hay reseñas.</p>}
            <div className="mt-4 space-y-4">
              {t.reviews.map((r) => (
                <div key={r.id} className="flex gap-3">
                  <Avatar name={r.student.name} src={r.student.avatarUrl} size={36} />
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{r.student.name} <span className="ml-2 font-normal text-slate-400">{fmtDate(r.createdAt)}</span></p>
                    <Stars value={r.rating} />
                    <p className="mt-1 text-sm text-slate-600">{r.comment}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside id="reservar" className="scroll-mt-20 lg:sticky lg:top-20 lg:h-fit">
          <div className="card p-6">
            <h2 className="text-lg font-bold text-navy-900">{consult ? "Reservá tu consulta" : "Reservá tu clase"}</h2>
            <p className="mb-4 text-xs text-slate-500">{consult ? "Consulta privada de 50 minutos por videollamada en AulaLive" : "Clase en vivo en el aula virtual de AulaLive"}</p>
            {user && user.role !== "STUDENT" ? (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">Ingresá con una cuenta de alumno para reservar.</p>
            ) : (
              <BookingWidget services={withSlots} back={`/profesor/${slug}`} />
            )}
          </div>
          {!consult && (
            <div className="card mt-4 p-5">
              <h2 className="mb-3 text-sm font-bold text-navy-900">¿Individual o grupal?</h2>
              <ModalityCompare compact />
            </div>
          )}
        </aside>
      </div>

      {/* Barra fija para reservar en el teléfono */}
      {t.services.length > 0 && (!user || user.role === "STUDENT") && (
        <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-slate-200 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur lg:hidden print:hidden">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">Desde</p>
            <p className="truncate text-lg font-extrabold text-navy-900">
              {gs(Math.min(...(individual.length ? individual : t.services).map((x) => x.price)))}
              <span className="text-xs font-medium text-slate-400"> {individual.length ? "/clase" : "/alumno"}</span>
            </p>
          </div>
          <a href="#reservar" className="btn btn-accent px-6 py-3">Reservar clase</a>
        </div>
      )}
    </div>
  );
}
