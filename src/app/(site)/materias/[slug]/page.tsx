import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowRight, BadgeCheck, CalendarClock, CheckCircle2, CreditCard, GraduationCap, MonitorPlay, Target, Users } from "lucide-react";
import { db } from "@/lib/db";
import { searchTeachers } from "@/lib/catalog";
import { fmtDateTime, gs } from "@/lib/format";
import { subjectPhoto } from "@/lib/subject-photos";
import { abs, CITIES, ldJson, ORGANIZATION_LD, SITE_NAME, subjectKeywords, subjectSeo, OG_BASE } from "@/lib/seo";
import { TeacherCard } from "@/components/teacher-card";
import { EmptyState, SubjectIcon } from "@/components/ui";

export const dynamic = "force-dynamic";

const load = cache(async (slug: string) => db.subject.findFirst({ where: { slug, active: true } }));

export async function generateMetadata(props: PageProps<"/materias/[slug]">): Promise<Metadata> {
  const s = await load((await props.params).slug);
  if (!s) return { title: "Materia" };
  const title = `Clases de ${s.name} online en Paraguay — Profesores particulares en vivo`;
  const description = `Clases particulares de ${s.name} online y en vivo con profesores verificados de Paraguay. ${s.description} Reservá tu horario, pagá en guaraníes con QR o tarjeta y aprendé desde casa.`;
  return {
    title: { absolute: `${title} · ${SITE_NAME}` },
    description,
    keywords: subjectKeywords(s),
    alternates: { canonical: `/materias/${s.slug}` },
    openGraph: { ...OG_BASE, url: `/materias/${s.slug}`, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SubjectLandingPage(props: PageProps<"/materias/[slug]">) {
  const { slug } = await props.params;
  const s = await load(slug);
  if (!s) notFound();
  const seo = subjectSeo(s);
  const now = new Date();
  const [teachers, groups, prices, others] = await Promise.all([
    searchTeachers({ materia: s.slug }),
    db.booking.findMany({
      where: { modality: "GROUP", status: "CONFIRMED", startAt: { gt: now }, service: { subjectId: s.id }, teacher: { status: "APPROVED", user: { status: "ACTIVE", role: "TEACHER" } } },
      include: { teacher: { include: { user: true } } },
      orderBy: { startAt: "asc" },
      take: 6,
    }),
    db.teacherService.aggregate({
      where: { subjectId: s.id, active: true, modality: "INDIVIDUAL", teacher: { status: "APPROVED", user: { status: "ACTIVE", role: "TEACHER" } } },
      _min: { price: true }, _max: { price: true }, _count: true,
    }),
    db.subject.findMany({ where: { active: true, NOT: { id: s.id } }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, category: true } }),
  ]);
  const lower = s.name.toLowerCase();
  const related = [...others.filter((o) => o.category === s.category), ...others.filter((o) => o.category !== s.category)].slice(0, 10);

  const faqs: [string, string][] = [
    [`¿Cómo son las clases de ${lower} online?`, `Son clases en vivo por videollamada dentro de AulaLive, con pizarra, chat y pantalla compartida. Te conectás desde el celular o la computadora, sin instalar nada, desde cualquier ciudad del Paraguay.`],
    [`¿Cuánto cuesta una clase de ${lower}?`, prices._min.price ? `Los precios los fija cada profesor. Hoy hay clases de ${lower} desde ${gs(prices._min.price)}${prices._max.price && prices._max.price !== prices._min.price ? ` hasta ${gs(prices._max.price)}` : ""} por clase individual de 50 minutos. En las clases grupales cada alumno paga el 50% del precio individual.` : `Cada profesor fija su precio en guaraníes, desde Gs. 30.000 por clase individual de 50 minutos. En las clases grupales cada alumno paga el 50%.`],
    [`¿Cómo pago la clase?`, `Pagás en guaraníes con QR desde la app de tu banco o billetera, o con tarjeta de crédito o débito. La reserva se confirma cuando el pago se aprueba y te avisamos con una notificación.`],
    [`¿Los profesores de ${lower} están verificados?`, `Sí. Cada profesor envía su perfil, formación y experiencia, y el equipo de AulaLive lo revisa antes de publicarlo. Además podés leer las reseñas de otros alumnos.`],
    [`¿Me avisan antes de la clase?`, `Sí, recibís una notificación 10 minutos antes de empezar y otra cuando el profesor entra al aula.`],
  ];

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      ORGANIZATION_LD,
      {
        "@type": "Course",
        "@id": abs(`/materias/${s.slug}#curso`),
        name: `Clases de ${s.name} online`,
        description: `${s.description} Clases particulares en vivo con profesores verificados de Paraguay.`,
        url: abs(`/materias/${s.slug}`),
        inLanguage: "es-PY",
        about: seo.topics,
        teaches: seo.topics,
        educationalLevel: seo.goals?.join(", "),
        keywords: subjectKeywords(s).join(", "),
        provider: { "@id": ORGANIZATION_LD["@id"] },
        hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "PT1H", inLanguage: "es" },
        ...(prices._min.price
          ? { offers: { "@type": "AggregateOffer", priceCurrency: "PYG", lowPrice: prices._min.price, highPrice: prices._max.price ?? prices._min.price, offerCount: prices._count, availability: "https://schema.org/InStock", category: "Clases particulares" } }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: abs("/") },
          { "@type": "ListItem", position: 2, name: "Materias", item: abs("/materias") },
          { "@type": "ListItem", position: 3, name: s.name, item: abs(`/materias/${s.slug}`) },
        ],
      },
      { "@type": "FAQPage", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
      ...(teachers.length
        ? [{ "@type": "ItemList", name: `Profesores de ${s.name}`, itemListElement: teachers.slice(0, 20).map((t, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/profesor/${t.slug}`), name: t.name })) }]
        : []),
    ],
  };

  return (
    <div className="bg-surface">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <Image src={subjectPhoto(s.slug)} alt={`Clases de ${s.name} online`} fill preload placeholder="blur" sizes="100vw" className="object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-900/90 to-navy-900/40" />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <nav aria-label="Ruta" className="text-sm text-brand-200">
            <Link href="/" className="hover:text-white">Inicio</Link> <span className="mx-1.5">/</span>
            <Link href="/materias" className="hover:text-white">Materias</Link> <span className="mx-1.5">/</span>
            <span className="text-white">{s.name}</span>
          </nav>
          <div className="mt-5 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-lg" style={{ color: s.color }}>
              <SubjectIcon icon={s.icon} className="h-6 w-6" />
            </span>
            <span className="badge bg-white/10 text-brand-100 ring-1 ring-white/15">{s.category}</span>
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-[-0.03em] sm:text-5xl">
            Clases de {s.name} online en Paraguay
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-brand-100">
            {s.description} Profesores particulares verificados, clases en vivo desde tu casa y pago en guaraníes.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/85">
            <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-coral-400" /> {teachers.length} {teachers.length === 1 ? "profesor disponible" : "profesores disponibles"}</span>
            {prices._min.price && <span className="flex items-center gap-1.5"><CreditCard className="h-4 w-4 text-coral-400" /> Desde {gs(prices._min.price)} por clase · grupales 50% menos</span>}
            <span className="flex items-center gap-1.5"><MonitorPlay className="h-4 w-4 text-coral-400" /> 100% online y en vivo</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#profesores" className="btn btn-accent btn-lg">Ver profesores de {s.name} <ArrowRight className="h-4 w-4" /></a>
            <Link href="/clases-grupales" className="btn btn-lg bg-white/10 text-white hover:bg-white/20">Clases grupales</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 sm:px-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <h2 className="text-2xl font-bold text-navy-900">¿Qué podés aprender en las clases de {lower}?</h2>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {seo.topics.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-slate-700"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" /> {t}</li>
            ))}
          </ul>
          <p className="mt-6 text-slate-600">
            En AulaLive encontrás profesores particulares de {lower} para todos los niveles: colegio, bachillerato, ingreso universitario y
            universidad. Cada clase es en vivo, uno a uno o en grupo reducido, con horarios que se adaptan a vos. Estudiá desde{" "}
            {CITIES.slice(0, 8).join(", ")} o cualquier punto del Paraguay.
          </p>
        </div>
        <div className="card p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Target className="h-5 w-5 text-brand-600" /> Ideal para</h2>
          <ul className="mt-4 space-y-3">
            {(seo.goals ?? ["Colegio y bachillerato", "Universidad", "Aprender a tu ritmo"]).map((g) => (
              <li key={g} className="flex items-start gap-2.5 text-sm text-slate-700"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {g}</li>
            ))}
          </ul>
        </div>
      </section>

      <section id="profesores" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Profesores de {s.name}</h2>
            <p className="text-slate-500">Verificados por AulaLive, con horarios disponibles.</p>
          </div>
          <Link href={`/profesores?materia=${s.slug}`} className="btn btn-outline btn-sm">Filtrar por nivel y precio <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mt-6">
          {teachers.length === 0 ? (
            <EmptyState title={`Pronto habrá profesores de ${s.name}`} text="¿Enseñás esta materia? Registrate como profesor y empezá a recibir alumnos." />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{teachers.slice(0, 9).map((t) => <TeacherCard key={t.slug} t={t} />)}</div>
          )}
        </div>
      </section>

      {groups.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
          <h2 className="text-2xl font-bold text-navy-900">Próximas clases grupales de {lower}</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => (
              <Link key={g.id} href={`/profesor/${g.teacher.slug}`} className="card flex items-start gap-3 p-5 transition hover:shadow-lg">
                <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                <div>
                  <p className="font-semibold text-navy-900">{g.title}</p>
                  <p className="text-sm text-slate-500">{fmtDateTime(g.startAt)} · {g.teacher.user.name}</p>
                  <p className="mt-1 text-sm font-bold text-navy-900">{gs(g.price)} por alumno</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white py-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Cómo reservar tu clase de {lower}</h2>
            <ol className="mt-5 space-y-4">
              {[
                ["Elegí tu profesor", "Mirá perfiles, precios, reseñas y horarios libres."],
                ["Reservá y pagá", "QR o tarjeta, en guaraníes. La confirmación es al instante."],
                ["Entrá al aula en vivo", "Te avisamos 10 minutos antes. Un toque y estás en clase."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                  <div><p className="font-semibold text-navy-900">{t}</p><p className="text-sm text-slate-500">{d}</p></div>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-500"><BadgeCheck className="h-4 w-4 text-sky-500" /> Profesores revisados uno por uno por el equipo de AulaLive.</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Preguntas frecuentes sobre clases de {lower}</h2>
            <div className="mt-5 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
              {faqs.map(([q, a]) => (
                <details key={q} className="group p-5">
                  <summary className="cursor-pointer list-none font-semibold text-navy-900 marker:hidden">{q}</summary>
                  <p className="mt-2 text-sm text-slate-600">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="text-xl font-bold text-navy-900">Otras materias</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {related.map((o) => (
            <Link key={o.slug} href={`/materias/${o.slug}`} className="badge bg-white px-3 py-1.5 text-sm text-navy-900 ring-1 ring-slate-200 hover:ring-brand-400">
              Clases de {o.name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
