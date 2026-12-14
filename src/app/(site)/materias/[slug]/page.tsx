import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowRight, BadgeCheck, CalendarClock, CheckCircle2, CreditCard, GraduationCap, MonitorPlay, ShieldCheck, Target, Users } from "lucide-react";
import { db } from "@/lib/db";
import { searchTeachers } from "@/lib/catalog";
import { fmtDateTime, gs } from "@/lib/format";
import { ownSubjectPhoto } from "@/lib/subject-photos";
import { AREA_NOTICE, areaKind, areaWords } from "@/lib/areas";
import { abs, CITIES, ldJson, ORGANIZATION_LD, SITE_NAME, subjectKeywords, subjectSeo, OG_BASE } from "@/lib/seo";
import { TeacherCard } from "@/components/teacher-card";
import { EmptyState, SubjectIcon } from "@/components/ui";

export const dynamic = "force-dynamic";

const load = cache(async (slug: string) => db.subject.findFirst({ where: { slug, active: true } }));

export async function generateMetadata(props: PageProps<"/materias/[slug]">): Promise<Metadata> {
  const s = await load((await props.params).slug);
  if (!s) return { title: "Materia" };
  const w = areaWords(s.category);
  const title = w.consult
    ? `Consultas de ${s.name} online en Paraguay — Profesionales verificados`
    : `Clases de ${s.name} online en Paraguay — Profesores particulares en vivo`;
  const description = w.consult
    ? `Consultas de ${s.name} online y en vivo con profesionales verificados de Paraguay. ${s.description} Reservá tu horario, pagá en guaraníes con QR o tarjeta y consultá desde casa.`
    : `Clases particulares de ${s.name} online y en vivo con profesores verificados de Paraguay. ${s.description} Reservá tu horario, pagá en guaraníes con QR o tarjeta y aprendé desde casa.`;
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
  const w = areaWords(s.category);
  const kind = areaKind(s.category);
  const notice = kind === "clases" ? null : AREA_NOTICE[kind];
  const photo = ownSubjectPhoto(s.slug);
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

  const priceText = prices._min.price
    ? `Los precios los fija cada ${w.pro}. Hoy hay ${w.plural} de ${lower} desde ${gs(prices._min.price)}${prices._max.price && prices._max.price !== prices._min.price ? ` hasta ${gs(prices._max.price)}` : ""} por ${w.singular} individual de 50 minutos.${w.consult ? "" : " En las clases grupales cada alumno paga el 50% del precio individual."}`
    : `Cada ${w.pro} fija su precio en guaraníes, desde Gs. 30.000 por ${w.singular} individual de 50 minutos.${w.consult ? "" : " En las clases grupales cada alumno paga el 50%."}`;
  const faqs: [string, string][] = w.consult
    ? [
        [`¿Cómo son las consultas de ${lower} online?`, `Son consultas privadas de 50 minutos por videollamada dentro de AulaLive. Te conectás desde el celular o la computadora, sin instalar nada, desde cualquier ciudad del Paraguay.`],
        [`¿Cuánto cuesta una consulta de ${lower}?`, priceText],
        [`¿Los profesionales están verificados?`, `Sí. Cada profesional envía su título, formación y experiencia, y el equipo de AulaLive lo revisa antes de publicarlo. Además podés leer las reseñas de otras personas.`],
        [`¿Es confidencial?`, `Sí. La consulta es entre vos y el profesional, no se graba y solo los participantes pueden entrar a la sala.`],
        [`¿Cómo pago la consulta?`, `Por adelantado, en guaraníes, con QR desde la app de tu banco o billetera, o con tarjeta. La reserva se confirma cuando el pago se aprueba.`],
      ]
    : [
        [`¿Cómo son las clases de ${lower} online?`, `Son clases en vivo por videollamada dentro de AulaLive, con pizarra, chat y pantalla compartida. Te conectás desde el celular o la computadora, sin instalar nada, desde cualquier ciudad del Paraguay.`],
        [`¿Cuánto cuesta una clase de ${lower}?`, priceText],
        [`¿Cómo pago la clase?`, `Pagás por adelantado en guaraníes con QR desde la app de tu banco o billetera, o con tarjeta de crédito o débito. La reserva se confirma cuando el pago se aprueba y te avisamos con una notificación.`],
        [`¿Los profesores de ${lower} están verificados?`, `Sí. Cada profesor envía su perfil, formación y experiencia, y el equipo de AulaLive lo revisa antes de publicarlo. Además podés leer las reseñas de otros alumnos.`],
        [`¿Me avisan antes de la clase?`, `Sí, recibís una notificación 10 minutos antes de empezar y otra cuando el profesor entra al aula.`],
      ];

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      ORGANIZATION_LD,
      {
        "@type": w.consult ? "Service" : "Course",
        "@id": abs(`/materias/${s.slug}#curso`),
        name: `${w.Plural} de ${s.name} online`,
        description: `${s.description} ${w.Plural} en vivo con ${w.pros} verificados de Paraguay.`,
        url: abs(`/materias/${s.slug}`),
        inLanguage: "es-PY",
        ...(w.consult
          ? { serviceType: `Consulta de ${s.name}`, areaServed: { "@type": "Country", name: "Paraguay" }, availableChannel: { "@type": "ServiceChannel", serviceUrl: abs(`/materias/${s.slug}`) } }
          : {
              about: seo.topics,
              teaches: seo.topics,
              educationalLevel: seo.goals?.join(", "),
              hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "PT50M", inLanguage: "es" },
            }),
        keywords: subjectKeywords(s).join(", "),
        provider: { "@id": ORGANIZATION_LD["@id"] },
        ...(prices._min.price
          ? { offers: { "@type": "AggregateOffer", priceCurrency: "PYG", lowPrice: prices._min.price, highPrice: prices._max.price ?? prices._min.price, offerCount: prices._count, availability: "https://schema.org/InStock", category: w.consult ? "Consultas profesionales" : "Clases particulares" } }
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
        ? [{ "@type": "ItemList", name: `${w.Pros} de ${s.name}`, itemListElement: teachers.slice(0, 20).map((t, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/profesor/${t.slug}`), name: t.name })) }]
        : []),
    ],
  };

  return (
    <div className="bg-surface">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <section className="relative overflow-hidden bg-navy-900 text-white">
        {photo ? (
          <Image src={photo} alt={`${w.Plural} de ${s.name} online`} fill preload placeholder="blur" sizes="100vw" className="object-cover opacity-30" />
        ) : (
          <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(50rem 30rem at 85% 20%, ${s.color}99 0%, transparent 65%)` }}>
            <SubjectIcon icon={s.icon} className="absolute -right-6 top-6 h-72 w-72 rotate-[-12deg] text-white/[0.07]" />
          </div>
        )}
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
            {w.Plural} de {s.name} online en Paraguay
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-brand-100">
            {s.description}{" "}
            {w.consult
              ? "Profesionales verificados, consultas privadas por videollamada y pago en guaraníes."
              : "Profesores particulares verificados, clases en vivo desde tu casa y pago en guaraníes."}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/85">
            <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-coral-400" /> {teachers.length === 0 ? `Estamos sumando ${w.pros}` : `${teachers.length} ${teachers.length === 1 ? `${w.pro} disponible` : `${w.pros} disponibles`}`}</span>
            {prices._min.price && <span className="flex items-center gap-1.5"><CreditCard className="h-4 w-4 text-coral-400" /> Desde {gs(prices._min.price)} por {w.singular}{w.consult ? "" : " · grupales 50% menos"}</span>}
            <span className="flex items-center gap-1.5"><MonitorPlay className="h-4 w-4 text-coral-400" /> 100% online y en vivo</span>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#profesores" className="btn btn-accent btn-lg">Ver {w.pros} de {s.name} <ArrowRight className="h-4 w-4" /></a>
            {!w.consult && <Link href="/clases-grupales" className="btn btn-lg bg-white/10 text-white hover:bg-white/20">Clases grupales</Link>}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 sm:px-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <h2 className="text-2xl font-bold text-navy-900">{w.consult ? `¿En qué te pueden ayudar en una consulta de ${lower}?` : `¿Qué podés aprender en las clases de ${lower}?`}</h2>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {seo.topics.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-slate-700"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" /> {t}</li>
            ))}
          </ul>
          <p className="mt-6 text-slate-600">
            {w.consult ? (
              <>
                En AulaLive encontrás profesionales de {lower} verificados uno por uno. Cada consulta es privada, dura 50 minutos y se hace por videollamada, con
                horarios que se adaptan a vos. Consultá desde {CITIES.slice(0, 8).join(", ")} o cualquier punto del Paraguay.
              </>
            ) : (
              <>
                En AulaLive encontrás profesores particulares de {lower} para todos los niveles. Cada clase es en vivo, uno a uno o en grupo reducido, con horarios
                que se adaptan a vos. Aprendé desde {CITIES.slice(0, 8).join(", ")} o cualquier punto del Paraguay.
              </>
            )}
          </p>
          {notice && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-sm text-brand-950">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              <p><b>{notice.title}.</b> {notice.text}</p>
            </div>
          )}
        </div>
        <div className="card p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Target className="h-5 w-5 text-brand-600" /> Ideal para</h2>
          <ul className="mt-4 space-y-3">
            {(seo.goals ?? (w.consult ? ["Consultas individuales", "Orientación a tu medida", "Desde tu casa, con privacidad"] : ["Principiantes", "Aprender a tu ritmo", "Practicar con un profesor"])).map((g) => (
              <li key={g} className="flex items-start gap-2.5 text-sm text-slate-700"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {g}</li>
            ))}
          </ul>
        </div>
      </section>

      <section id="profesores" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-navy-900">{w.Pros} de {s.name}</h2>
            <p className="text-slate-500">Verificados por AulaLive, con horarios disponibles.</p>
          </div>
          <Link href={`/profesores?materia=${s.slug}`} className="btn btn-outline btn-sm">Filtrar por nivel y precio <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mt-6">
          {teachers.length === 0 ? (
            <EmptyState
              title={`Pronto habrá ${w.pros} de ${s.name}`}
              text={w.consult ? "¿Sos profesional de esta área? Registrate y empezá a recibir consultas." : "¿Enseñás esto? Registrate como profesor y empezá a recibir alumnos."}
              action={<Link href="/registro-profesor" className="btn btn-outline btn-sm">{w.consult ? "Registrarme como profesional" : "Registrarme como profesor"}</Link>}
            />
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
            <h2 className="text-2xl font-bold text-navy-900">Cómo reservar tu {w.singular} de {lower}</h2>
            <ol className="mt-5 space-y-4">
              {[
                [`Elegí tu ${w.pro}`, "Mirá perfiles, precios, reseñas y horarios libres."],
                ["Reservá y pagá por adelantado", "QR o tarjeta, en guaraníes. La confirmación es al instante."],
                [w.consult ? "Conectate a la consulta" : "Entrá al aula en vivo", `Te avisamos 10 minutos antes. Un toque y estás en tu ${w.singular} de 50 minutos.`],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                  <div><p className="font-semibold text-navy-900">{t}</p><p className="text-sm text-slate-500">{d}</p></div>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-500"><BadgeCheck className="h-4 w-4 text-sky-500" /> {w.Pros} revisados uno por uno por el equipo de AulaLive.</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Preguntas frecuentes sobre {w.plural} de {lower}</h2>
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
        <h2 className="text-xl font-bold text-navy-900">Otras áreas</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {related.map((o) => (
            <Link key={o.slug} href={`/materias/${o.slug}`} className="badge bg-white px-3 py-1.5 text-sm text-navy-900 ring-1 ring-slate-200 hover:ring-brand-400">
              {areaWords(o.category).Plural} de {o.name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
