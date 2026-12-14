import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import {
  ArrowRight, Video, ShieldCheck, PenTool, CreditCard, UserPlus, Search, CalendarCheck, GraduationCap, QrCode, Wallet,
  BadgeCheck, MonitorUp, MessageSquare, FileText, Star, Smartphone, ChevronDown, Banknote, Mic, Paperclip, Undo2,
  Type, Eraser, Users, CheckCircle2, Clock3, Headphones, Sparkles, Mail,
} from "lucide-react";
import { db } from "@/lib/db";
import { featuredTeachers } from "@/lib/catalog";
import { gs } from "@/lib/format";
import { CLASS_MINUTES, GROUP_DISCOUNT_PCT, MIN_CLASS_PRICE, MIN_GROUP_SEAT_PRICE } from "@/lib/pricing";
import { TeacherCard } from "@/components/teacher-card";
import { abs, ldJson, ORGANIZATION_LD, SITE_URL } from "@/lib/seo";
import { Avatar, SubjectIcon } from "@/components/ui";

import hero from "@/assets/photos/hero.jpg";
import studentHeadphones from "@/assets/photos/student-headphones.jpg";
import studentHome from "@/assets/photos/student-home.jpg";
import teacherDesk from "@/assets/photos/teacher-desk.jpg";
import teacherBoard from "@/assets/photos/teacher-board.jpg";
import group from "@/assets/photos/group.jpg";
import friends from "@/assets/photos/friends.jpg";
import campus from "@/assets/photos/campus.jpg";
import { subjectPhoto } from "@/lib/subject-photos";
import { CONSULT_AREAS } from "@/lib/areas";

export const dynamic = "force-dynamic";

const POPULAR = [
  ["Matemáticas", "matematicas"], ["Inglés", "ingles"], ["Psicología", "psicologia"], ["Programación", "programacion"], ["Cocina", "cocina"], ["Abogados", "consulta-legal"],
];

const STEPS = [
  { icon: UserPlus, title: "Creá tu cuenta", text: "Gratis y en un minuto, como alumno o como profesor." },
  { icon: Search, title: "Elegí a tu profe", text: "Filtrá por materia, nivel, precio y reseñas de otros alumnos." },
  { icon: CalendarCheck, title: "Reservá y pagá", text: "Tomá un horario libre y pagá con QR, tarjeta o transferencia." },
  { icon: GraduationCap, title: "Entrá al aula", text: "Video, pizarra y chat en el navegador. También desde el celular." },
];

const CLASSROOM = [
  { i: Video, t: "Video y audio en vivo", d: "Cámara, micrófono y pantalla compartida." },
  { i: PenTool, t: "Pizarra colaborativa", d: "Lápiz, formas, imágenes y páginas." },
  { i: Type, t: "Texto con el teclado", d: "Fórmulas, código y símbolos como π o √." },
  { i: Undo2, t: "Deshacer y limpiar", d: "Borrá de a uno o limpiá todo de una vez." },
  { i: Paperclip, t: "Chat con archivos", d: "Fotos, videos, PDF, emojis y notas de voz." },
  { i: MonitorUp, t: "Desde cualquier equipo", d: "Compu, tablet o celular, sin instalar nada." },
];

const FAQ = [
  { q: "¿Cómo pago mis clases?", a: "Con tarjeta de crédito o débito, QR desde la app de tu banco o transferencia. La reserva queda confirmada recién cuando el pago se acredita." },
  { q: "¿Qué necesito para tomar una clase?", a: "Una computadora o un celular con navegador actualizado, cámara y micrófono. No hace falta instalar nada." },
  { q: "¿Puedo cancelar o reprogramar?", a: "Sí, según la política que publica cada profesor. Si cancelás con anticipación, se te devuelve lo que corresponde." },
  { q: "¿Cuánto cuesta y cuánto dura una clase?", a: "Desde Gs. 30.000 la clase individual de 50 minutos; cada profesor fija su precio. En las clases grupales cada alumno paga el 50%. Se paga por adelantado al reservar." },
  { q: "¿Individual o grupal?", a: "Recomendamos la individual: la atención del profe es 100% para vos y a tu ritmo. La grupal es 50% más económica, todos entran con el mismo enlace y la atención se reparte entre los alumnos." },
  { q: "¿Cuánto gana un profesor?", a: "El 80% de cada clase. AulaLive retiene el 20% y a cambio le consigue alumnos, lo promociona, cobra por él y le da el aula virtual y el soporte." },
  { q: "¿Las clases quedan grabadas?", a: "Todavía no. Lo que sí queda es todo lo compartido en el chat: fotos, PDF y audios, en la pestaña Archivos de la clase." },
];

function Photo({ src, alt, className = "", sizes, eager = false }: { src: StaticImageData; alt: string; className?: string; sizes: string; eager?: boolean }) {
  return (
    <Image
      src={src}
      alt={alt}
      placeholder="blur"
      sizes={sizes}
      className={`h-full w-full object-cover ${className}`}
      {...(eager ? { preload: true, loading: "eager" as const, fetchPriority: "high" as const } : {})}
    />
  );
}

export const metadata: Metadata = { alternates: { canonical: "/" } };

const H2 = "text-3xl font-extrabold tracking-[-0.03em] sm:text-[2.6rem] sm:leading-[1.1]";

export default async function Home() {
  const now = new Date();
  const [subjects, teachers, stats, reviews, faces] = await Promise.all([
    db.subject.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, take: 8 }),
    featuredTeachers(6),
    Promise.all([
      db.user.count({ where: { role: "STUDENT" } }),
      db.teacherProfile.count({ where: { status: "APPROVED" } }),
      db.booking.count({ where: { status: "COMPLETED" } }),
      db.review.aggregate({ _avg: { rating: true }, _count: true }),
      db.booking.count({ where: { status: "CONFIRMED", startAt: { lte: now }, endAt: { gte: now } } }),
    ]),
    db.review.findMany({ where: { rating: 5 }, include: { student: true, teacher: { include: { user: true } } }, orderBy: { createdAt: "desc" }, take: 3 }),
    db.user.findMany({ where: { role: "TEACHER", status: "ACTIVE", avatarUrl: { not: null }, teacher: { status: "APPROVED" } }, select: { name: true, avatarUrl: true }, take: 5 }),
  ]);
  const [studentCount, teacherCount, classCount, ratingAgg, liveNow] = stats;
  const rating = ratingAgg._avg.rating ?? 5;
  const lead = teachers[0];

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      ORGANIZATION_LD,
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#sitio`,
        url: SITE_URL,
        name: "AulaLive",
        inLanguage: "es-PY",
        publisher: { "@id": ORGANIZATION_LD["@id"] },
        potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/profesores?q={search_term_string}` }, "query-input": "required name=search_term_string" },
      },
      {
        "@type": "OfferCatalog",
        name: "Clases particulares online",
        itemListElement: subjects.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Course", name: `Clases de ${s.name} online`, description: s.description, url: abs(`/materias/${s.slug}`), provider: { "@id": ORGANIZATION_LD["@id"] } } })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      {/* ───────── HERO ───────── */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_85%_10%,#2639cc_0%,transparent_60%),radial-gradient(40rem_30rem_at_0%_100%,#1b2780_0%,transparent_70%)]" />
        <div className="relative mx-auto grid grid-cols-1 max-w-7xl items-center gap-14 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-24 lg:pt-16">
          <div className="animate-rise">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-white ring-1 ring-white/15">
              <span className="h-2 w-2 rounded-full bg-coral-500 animate-pulse-dot" />
              {liveNow > 0 ? `${liveNow} ${liveNow === 1 ? "clase" : "clases"} en vivo ahora mismo` : "Clases en vivo todos los días"}
            </span>
            <h1 className="mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:text-[4.1rem]">
              Aprendé en vivo con los mejores profes de Paraguay
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-brand-100">
              Elegí a tu profesor, reservá un horario y entrá al aula con video, pizarra y chat. Desde la compu o el celular, sin instalar nada.
            </p>

            <form action="/profesores" className="mt-8 flex max-w-xl items-center gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-black/30">
              <Search className="ml-2.5 h-5 w-5 shrink-0 text-slate-400" />
              <input name="q" placeholder="¿Qué querés aprender? Ej: álgebra, inglés…" className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-base text-ink outline-none placeholder:text-slate-400" aria-label="Buscar materia o profesor" />
              <button className="btn btn-accent px-5 py-3 text-[0.95rem]">Buscar</button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-brand-200">Lo más buscado:</span>
              {POPULAR.map(([label, slug]) => (
                <Link key={label} href={`/materias/${slug}`} className="rounded-full bg-white/10 px-3 py-1 font-medium text-white ring-1 ring-white/15 transition hover:bg-white/20">
                  {label}
                </Link>
              ))}
            </div>

            <div className="mt-9 flex items-center gap-4">
              <div className="flex -space-x-3">
                {faces.map((f) => <Avatar key={f.name} name={f.name} src={f.avatarUrl} size={44} className="ring-navy-900" />)}
              </div>
              <div className="text-sm">
                <p className="flex flex-wrap items-center gap-1.5 font-bold">
                  <Star className="h-4 w-4 fill-sun-400 text-sun-400" /> {rating.toFixed(1)} de 5
                  <span className="hidden font-medium text-brand-200 sm:inline">· {ratingAgg._count} reseñas</span>
                </p>
                <p className="text-brand-200">{teacherCount} profesores verificados por nuestro equipo</p>
              </div>
            </div>
          </div>

          {/* Collage: foto real + piezas del aula */}
          <div className="relative mx-auto w-full max-w-[32rem] lg:max-w-none">
            <div className="absolute -right-16 -top-10 h-72 w-72 rounded-full bg-coral-500 sm:h-96 sm:w-96" />
            <div className="absolute -bottom-12 -left-10 h-44 w-44 rounded-full border-[18px] border-brand-500/50" />
            <div className="relative ml-auto aspect-[4/4.6] w-[88%] overflow-hidden rounded-[2rem] shadow-2xl shadow-black/40 ring-1 ring-white/10">
              <Photo src={hero} alt="Alumna con auriculares tomando una clase en vivo desde su computadora" sizes="(min-width:1024px) 40vw, 90vw" eager />
            </div>

            {/* Profe en vivo */}
            <div className="absolute left-0 top-6 w-48 animate-float sm:top-8 sm:w-56 rounded-2xl bg-white p-3 text-ink shadow-2xl shadow-black/30">
              <div className="flex items-center gap-3">
                <span className="relative">
                  <Avatar name="Carlos Méndez" src="/avatars/carlos.jpg" size={44} />
                  <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">Prof. Carlos Méndez</p>
                  <p className="flex items-center gap-1 text-xs font-semibold text-coral-600"><span className="h-1.5 w-1.5 rounded-full bg-coral-500" /> En vivo · Álgebra</p>
                </div>
              </div>
              <div className="mt-3 flex h-6 items-end gap-[3px]" aria-hidden>
                {[6, 14, 9, 20, 12, 24, 16, 10, 18, 8, 22, 13, 7, 17, 11, 19, 9, 15].map((h, i) => (
                  <span key={i} className="w-1.5 rounded-full bg-brand-500" style={{ height: h }} />
                ))}
              </div>
            </div>

            {/* Chat */}
            <div className="absolute -right-1 top-[42%] hidden w-52 rounded-2xl rounded-br-md bg-white px-3.5 py-2.5 text-sm text-ink shadow-2xl shadow-black/30 sm:-right-4 sm:block">
              <p className="text-xs font-bold text-brand-600">María</p>
              <p>¡Ahora sí entendí! ¿Me pasás el PDF?</p>
              <p className="mt-2 flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5 text-xs font-semibold"><FileText className="h-4 w-4 text-coral-600" /> Ejercicios.pdf</p>
            </div>

            {/* Pizarra */}
            <div className="absolute -bottom-10 left-0 w-52 rounded-2xl bg-white p-3 text-ink shadow-2xl shadow-black/30 sm:w-72">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500"><PenTool className="h-3.5 w-3.5 text-brand-600" /> Pizarra · página 2</p>
                <span className="flex gap-1">
                  {["#0d1438", "#ff5f3a", "#2639cc", "#16a34a"].map((c) => <span key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />)}
                </span>
              </div>
              <svg viewBox="0 0 260 92" className="mt-1 w-full" aria-hidden>
                <path d="M8 84 H 250 M 110 90 V 6" stroke="#cbd2e6" strokeWidth="1.5" />
                <path d="M30 14 C 60 96, 160 96, 190 14" fill="none" stroke="#2639cc" strokeWidth="3" strokeLinecap="round" />
                <circle cx="70" cy="62" r="4" fill="#ff5f3a" /><circle cx="150" cy="62" r="4" fill="#ff5f3a" />
                <text x="160" y="28" fontSize="16" fontWeight="700" fill="#0d1438" fontFamily="ui-serif, Georgia, serif">x² − 4x + 3</text>
                <text x="196" y="52" fontSize="12" fontWeight="700" fill="#e8461f">x = 1 ó 3</text>
              </svg>
            </div>

            {/* Pago */}
            <div className="absolute -bottom-6 right-0 hidden items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-ink shadow-2xl shadow-black/30 sm:flex">
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              <div className="leading-tight">
                <p className="text-sm font-bold">Pago confirmado</p>
                <p className="text-xs text-slate-500">QR · {gs(100000)}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── CIFRAS Y MEDIOS DE PAGO ───────── */}
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {[
              [studentCount.toLocaleString("es-PY"), "alumnos registrados"],
              [teacherCount.toLocaleString("es-PY"), "profesores verificados"],
              [classCount.toLocaleString("es-PY"), "clases dictadas"],
              [rating.toFixed(1), "calificación promedio"],
            ].map(([v, l]) => (
              <div key={l} className="flex flex-col-reverse">
                <dt className="mt-1 text-sm text-slate-500">{l}</dt>
                <dd className="text-4xl font-extrabold tracking-tight text-navy-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-2xl bg-surface p-4">
            <p className="text-sm font-semibold text-navy-900">Pagá como prefieras, siempre seguro</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-semibold text-slate-600">
              {[[QrCode, "QR bancario"], [CreditCard, "Tarjeta"], [Banknote, "Transferencia"]].map(([I, t]) => {
                const Icon = I as typeof QrCode;
                return (
                  <span key={t as string} className="flex flex-col items-center gap-1.5 rounded-xl bg-white px-2 py-3 text-center ring-1 ring-slate-200/70">
                    <Icon className="h-5 w-5 text-brand-600" /> {t as string}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ───────── MATERIAS ───────── */}
      <section className="bg-surface py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className={`${H2} text-navy-900`}>Todas las materias, con profes que las dominan</h2>
              <p className="mt-3 text-lg text-slate-600">Desde apoyo escolar hasta ingreso a la universidad, idiomas, música, programación, cocina, repostería y maquillaje.</p>
            </div>
            <Link href="/materias" className="btn btn-outline">Ver todas las materias <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {subjects.map((s) => (
              <Link key={s.id} href={`/materias/${s.slug}`} className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-navy-900 sm:aspect-[5/6]">
                <Photo src={subjectPhoto(s.slug)} alt="" sizes="(min-width:1024px) 22vw, 45vw" className="transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" />
                <span className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-lg sm:left-4 sm:top-4" style={{ color: s.color }}>
                  <SubjectIcon icon={s.icon} className="h-5.5 w-5.5" />
                </span>
                <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
                  <p className="text-lg font-bold sm:text-xl">{s.name}</p>
                  <p className="mt-0.5 hidden text-sm text-white/80 sm:line-clamp-2">{s.description}</p>
                  <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-coral-300">Ver profes <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── CONSULTAS CON PROFESIONALES ───────── */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <p className="text-sm font-bold text-brand-600">Consultas con profesionales</p>
            <h2 className={`${H2} mt-2 text-navy-900`}>¿Necesitás ayuda o un consejo profesional?</h2>
            <p className="mt-3 text-lg text-slate-600">
              Además de clases, en AulaLive podés consultar en privado con psicólogos, orientadores de pareja y familia, abogados y asesores de negocios. Consultas de
              {" "}{CLASS_MINUTES} minutos por videollamada, desde {gs(MIN_CLASS_PRICE)}.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {CONSULT_AREAS.map((a) => (
              <Link
                key={a.kind}
                href={`/materias#${a.category.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")}`}
                className="group relative flex flex-col overflow-hidden rounded-3xl p-7 text-white shadow-xl shadow-navy-900/10 transition hover:-translate-y-1"
                style={{ background: `linear-gradient(145deg, ${a.color} 0%, #0b1440 100%)` }}
              >
                <SubjectIcon icon={a.icon} className="absolute -bottom-8 -right-6 h-44 w-44 rotate-[-12deg] text-white/10" />
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                  <SubjectIcon icon={a.icon} className="h-6 w-6" />
                </span>
                <p className="mt-5 text-2xl font-extrabold tracking-tight">{a.title}</p>
                <p className="mt-2 text-white/85">{a.text}</p>
                <span className="relative mt-6 inline-flex items-center gap-1 text-sm font-semibold text-coral-300">
                  Ver profesionales <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate-500">
            ¿Sos psicólogo, abogado, administrador o asesor? <Link href="/registro-profesor" className="font-semibold text-brand-700 hover:underline">Registrate y ofrecé tus consultas</Link>.
          </p>
        </div>
      </section>

      {/* ───────── CÓMO FUNCIONA ───────── */}
      <section id="como-funciona" className="bg-white py-20">
        <div className="mx-auto grid grid-cols-1 max-w-7xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-2">
          <div className="relative order-last pb-6 lg:order-first">
            <div className="relative aspect-[5/5.2] overflow-hidden rounded-[2rem]">
              <Photo src={studentHeadphones} alt="Niña con auriculares atenta a su clase en la computadora" sizes="(min-width:1024px) 45vw, 95vw" />
            </div>
            <div className="absolute bottom-0 right-3 w-72 rounded-2xl bg-white p-4 shadow-2xl shadow-navy-900/20 ring-1 ring-slate-100 sm:-right-6">
              <p className="text-xs font-semibold text-slate-500">Tu próxima clase</p>
              <div className="mt-2 flex items-center gap-3">
                <Avatar name="Juan Pérez" src="/avatars/juan.jpg" size={42} />
                <div>
                  <p className="text-sm font-bold text-navy-900">Física · Juan Pérez</p>
                  <p className="flex items-center gap-1 text-xs text-slate-500"><Clock3 className="h-3.5 w-3.5" /> Hoy, 18:00 · 50 min</p>
                </div>
              </div>
              <span className="btn btn-accent mt-3 w-full">Entrar al aula</span>
            </div>
          </div>
          <div>
            <h2 className={`${H2} text-navy-900`}>De la búsqueda al aula en cuatro pasos</h2>
            <p className="mt-3 text-lg text-slate-600">Sin suscripciones ni inscripción. Pagás solo las clases que tomás.</p>
            <ol className="mt-8 space-y-2">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4 rounded-2xl p-4 transition hover:bg-surface">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${i === 3 ? "bg-coral-500 text-ink" : "bg-brand-50 text-brand-600"}`}>
                    <s.icon className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-lg font-bold text-navy-900">{s.title}</p>
                    <p className="text-slate-600">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/registro-alumno" className="btn btn-primary px-6 py-3">Crear cuenta gratis <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/como-funciona" className="btn btn-ghost px-5 py-3">Ver más detalles</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── PROFESORES DESTACADOS ───────── */}
      <section className="bg-surface py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className={`${H2} text-navy-900`}>Profesores destacados</h2>
              <p className="mt-3 text-lg text-slate-600">Verificados uno por uno, con reseñas de alumnos y horarios libres esta semana.</p>
            </div>
            <Link href="/profesores" className="btn btn-outline">Ver todos <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {teachers.map((t) => <TeacherCard key={t.slug} t={t} />)}
          </div>
        </div>
      </section>

      {/* ───────── AULA VIRTUAL ───────── */}
      <section className="relative overflow-hidden bg-navy-950 py-20 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50rem_30rem_at_100%_0%,#1e2ca3_0%,transparent_65%)]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-10">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-coral-300"><Sparkles className="h-4 w-4" /> Aula virtual</span>
              <h2 className={`${H2} mt-4`}>Un aula hecha para explicar, preguntar y practicar</h2>
            </div>
            <p className="text-lg text-brand-100">Todo en una sola pantalla y directamente en el navegador. El profe decide quién dibuja en la pizarra y los alumnos siguen su página automáticamente.</p>
          </div>

          {/* Maqueta del aula */}
          <div className="mt-12 rounded-[1.75rem] bg-white/5 p-2 ring-1 ring-white/10 sm:p-3">
            <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-navy-900 lg:grid-cols-[1fr_1.35fr_0.9fr]">
              <div className="grid grid-rows-[1fr_auto] gap-2 p-2">
                <div className="relative min-h-56 overflow-hidden rounded-xl">
                  <Photo src={teacherDesk} alt="Profesora sonriendo frente a su computadora durante una clase" sizes="(min-width:1024px) 30vw, 95vw" />
                  <span className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-md bg-coral-500 px-2 py-0.5 text-xs font-bold text-ink"><span className="h-1.5 w-1.5 rounded-full bg-ink" /> En vivo · 24:18</span>
                  <span className="absolute bottom-2.5 left-2.5 rounded-lg bg-black/55 px-2 py-1 text-xs font-semibold backdrop-blur">Prof. Laura Torres</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[["María", "/avatars/maria.jpg"], ["Sofía", "/avatars/sofia.jpg"]].map(([n, src]) => (
                    <div key={n} className="relative aspect-video overflow-hidden rounded-xl bg-navy-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                      <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold"><Mic className="h-3 w-3" /> {n}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-y border-white/10 bg-white p-3 text-ink lg:border-x lg:border-y-0">
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-surface p-1.5">
                  {[PenTool, Type, Eraser, Undo2].map((I, i) => (
                    <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-lg ${i === 1 ? "bg-brand-600 text-white" : "text-slate-600"}`}><I className="h-4 w-4" /></span>
                  ))}
                  <span className="mx-1 h-5 w-px bg-slate-300" />
                  {["#0d1438", "#ff5f3a", "#2639cc", "#16a34a"].map((c) => <span key={c} className="h-4 w-4 rounded-full ring-2 ring-white" style={{ background: c }} />)}
                  <span className="ml-auto rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate-500">Pág. 2 / 3</span>
                </div>
                <svg viewBox="0 0 400 250" className="mt-2 w-full" role="img" aria-label="Pizarra con una molécula de agua y una ecuación química">
                  <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="#d7dcec" /></pattern></defs>
                  <rect width="400" height="250" fill="url(#dots)" />
                  <line x1="84" y1="128" x2="56" y2="164" stroke="#0d1438" strokeWidth="3" />
                  <line x1="136" y1="128" x2="164" y2="164" stroke="#0d1438" strokeWidth="3" />
                  <circle cx="110" cy="105" r="34" fill="#ffe4da" stroke="#e8461f" strokeWidth="3" />
                  <text x="110" y="113" textAnchor="middle" fontSize="24" fontWeight="800" fill="#c2361a">O</text>
                  {[[46, 178], [174, 178]].map(([x, y]) => (
                    <g key={x}><circle cx={x} cy={y} r="20" fill="#dfe6ff" stroke="#2639cc" strokeWidth="3" /><text x={x} y={y + 7} textAnchor="middle" fontSize="18" fontWeight="800" fill="#1e2ca3">H</text></g>
                  ))}
                  <text x="86" y="232" fontSize="15" fontWeight="700" fill="#64748b">104,5°</text>
                  <text x="218" y="70" fontSize="20" fontWeight="800" fill="#0d1438" fontFamily="ui-serif, Georgia, serif">2H₂ + O₂ → 2H₂O</text>
                  <path d="M218 82 q 90 10 170 0" fill="none" stroke="#ff5f3a" strokeWidth="4" strokeLinecap="round" opacity=".7" />
                  <rect x="228" y="118" width="156" height="56" rx="10" fill="#fff4f0" stroke="#ff9f82" strokeWidth="2" />
                  <text x="242" y="142" fontSize="14" fontWeight="700" fill="#c2361a">Tarea:</text>
                  <text x="242" y="162" fontSize="14" fill="#0d1438">balancear 3 ecuaciones</text>
                </svg>
              </div>

              <div className="flex flex-col gap-2 p-3 text-sm">
                <p className="flex items-center gap-2 font-bold"><MessageSquare className="h-4 w-4 text-coral-400" /> Chat de la clase</p>
                <div className="rounded-xl rounded-tl-sm bg-white/10 px-3 py-2"><b className="text-coral-300">Laura</b><p>Les dejo la guía 👇</p>
                  <p className="mt-1.5 flex items-center gap-2 rounded-lg bg-white/10 px-2 py-1.5 text-xs font-semibold"><FileText className="h-4 w-4 text-coral-300" /> Guía-estequiometría.pdf</p></div>
                <div className="ml-6 rounded-xl rounded-tr-sm bg-brand-600 px-3 py-2"><b className="text-brand-100">María</b>
                  <p className="mt-1 flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20"><Mic className="h-3.5 w-3.5" /></span>
                    <span className="flex h-4 items-end gap-[2px]" aria-hidden>{[5, 10, 7, 14, 9, 12, 6, 11, 8, 13, 5].map((h, i) => <span key={i} className="w-1 rounded-full bg-white/70" style={{ height: h }} />)}</span>
                    <span className="text-xs">0:12</span></p></div>
                <div className="rounded-xl rounded-tl-sm bg-white/10 px-3 py-2"><b className="text-coral-300">Sofía</b><p>¿El ángulo siempre es 104,5°?</p>
                  <p className="mt-1 text-xs">👍 2 · ❤️ 1</p></div>
                <p className="mt-auto rounded-xl bg-white/5 px-3 py-2.5 text-slate-400 ring-1 ring-white/10">Escribí un mensaje…</p>
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {CLASSROOM.map((f) => (
              <div key={f.t} className="flex gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-coral-300"><f.i className="h-5 w-5" /></span>
                <div>
                  <p className="font-semibold">{f.t}</p>
                  <p className="text-sm text-brand-200">{f.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── PARA ALUMNOS / PROFESORES ───────── */}
      <section className="bg-white py-20">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
          <article className="flex flex-col overflow-hidden rounded-[2rem] bg-brand-50">
            <div className="relative aspect-[16/9]">
              <Photo src={studentHome} alt="Estudiante tomando apuntes frente a su computadora en casa" sizes="(min-width:1024px) 45vw, 95vw" />
            </div>
            <div className="flex flex-1 flex-col p-7 sm:p-9">
              <p className="text-sm font-bold text-brand-600">Para estudiantes</p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">Encontrá al profe ideal para vos</h3>
              <ul className="mb-7 mt-5 grid grid-cols-1 gap-2.5 text-slate-700 sm:grid-cols-2">
                {["Profesores verificados con reseñas", "Clases individuales o grupales", "Pago con QR o tarjeta", "Archivos y chat de cada clase"].map((x) => (
                  <li key={x} className="flex gap-2"><BadgeCheck className="h-5 w-5 shrink-0 text-brand-600" /> {x}</li>
                ))}
              </ul>
              <Link href="/registro-alumno" className="btn btn-primary mt-auto self-start px-6 py-3">Quiero aprender <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </article>
          <article className="flex flex-col overflow-hidden rounded-[2rem] bg-navy-900 text-white">
            <div className="relative aspect-[16/9]">
              <Photo src={teacherBoard} alt="Profesor escribiendo ecuaciones en el pizarrón" sizes="(min-width:1024px) 45vw, 95vw" />
            </div>
            <div className="flex flex-1 flex-col p-7 sm:p-9">
              <p className="text-sm font-bold text-coral-300">Para profesores</p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Enseñá online y cobrá por lo que sabés</h3>
              <ul className="mb-7 mt-5 grid grid-cols-1 gap-2.5 text-brand-100 sm:grid-cols-2">
                {["Recibís el 80% de cada clase", "Te conseguimos alumnos y te promocionamos", "Vos definís tarifas y horarios", "Grupales: más alumnos por hora"].map((x) => (
                  <li key={x} className="flex gap-2"><BadgeCheck className="h-5 w-5 shrink-0 text-coral-400" /> {x}</li>
                ))}
              </ul>
              <Link href="/registro-profesor" className="btn btn-accent mt-auto self-start px-6 py-3">Quiero enseñar <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </article>
        </div>
      </section>

      {/* ───────── PRECIOS ───────── */}
      <section id="precios" className="bg-surface py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className={`${H2} text-navy-900`}>Precios claros, sin sorpresas</h2>
            <p className="mt-3 text-lg text-slate-600">Cada profe define su tarifa, desde {gs(MIN_CLASS_PRICE)} por clase de {CLASS_MINUTES} minutos. Sin suscripción ni costo de inscripción: pagás por adelantado solo las clases que tomás.</p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="card flex flex-col p-7">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Headphones className="h-6 w-6" /></span>
              <p className="mt-5 flex items-center gap-2 font-bold text-navy-900">Clase individual <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-bold text-white">Recomendada</span></p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight text-navy-900">desde {gs(MIN_CLASS_PRICE)}</p>
              <p className="text-sm text-slate-500">por clase de {CLASS_MINUTES} minutos</p>
              <ul className="mb-7 mt-6 space-y-2.5 text-slate-700">
                {["Atención 100% para vos, a tu ritmo", "Avanzás más rápido", "Pizarra, chat y archivos incluidos"].map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" /> {x}</li>)}
              </ul>
              <Link href="/profesores" className="btn btn-outline mt-auto">Buscar profesor</Link>
            </div>
            <div className="relative flex flex-col overflow-hidden rounded-[1.1rem] bg-navy-900 text-white shadow-2xl shadow-navy-900/30">
              <div className="relative h-40">
                <Photo src={group} alt="Grupo de estudiantes aprendiendo juntos alrededor de una computadora" sizes="(min-width:1024px) 30vw, 95vw" />
                <span className="absolute left-4 top-4 rounded-full bg-coral-500 px-3 py-1 text-xs font-bold text-ink">La opción más económica</span>
              </div>
              <div className="flex flex-1 flex-col p-7">
                <p className="font-bold">Clase grupal</p>
                <p className="mt-1 text-4xl font-extrabold tracking-tight">desde {gs(MIN_GROUP_SEAT_PRICE)}</p>
                <p className="text-sm text-brand-200">por alumno · {GROUP_DISCOUNT_PCT}% menos que la individual</p>
                <ul className="mb-7 mt-6 space-y-2.5 text-brand-100">
                  {["Mismo enlace al aula para todos", "Aprendé junto a otros alumnos", "La atención del profe se reparte"].map((x) => <li key={x} className="flex gap-2"><Users className="h-5 w-5 shrink-0 text-coral-400" /> {x}</li>)}
                </ul>
                <Link href="/clases-grupales" className="btn btn-accent mt-auto">Ver clases grupales</Link>
              </div>
            </div>
            <div className="card flex flex-col p-7">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-coral-100 text-coral-700"><Wallet className="h-6 w-6" /></span>
              <p className="mt-5 font-bold text-navy-900">Para profesores</p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight text-navy-900">80% para vos</p>
              <p className="text-sm text-slate-500">AulaLive retiene el 20% y te consigue alumnos</p>
              <div className="mb-7 mt-6 rounded-xl bg-surface p-4 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Clase de</span><b className="text-navy-900">{gs(100000)}</b></div>
                <div className="mt-2 flex justify-between"><span className="text-slate-500">Para el profesor</span><b className="text-emerald-600">{gs(80000)}</b></div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2"><span className="text-slate-500">Comisión AulaLive</span><b className="text-navy-900">{gs(20000)}</b></div>
              </div>
              <Link href="/registro-profesor" className="btn btn-outline mt-auto">Postularme como profe</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── TESTIMONIOS ───────── */}
      {reviews.length > 0 && (
        <section className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className={`${H2} max-w-2xl text-navy-900`}>Lo que cuentan los alumnos</h2>
              <p className="flex items-center gap-2 text-lg font-bold text-navy-900"><Star className="h-6 w-6 fill-sun-400 text-sun-400" /> {rating.toFixed(1)} <span className="text-base font-medium text-slate-500">promedio de {ratingAgg._count} reseñas</span></p>
            </div>
            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
              {reviews.map((r, i) => (
                <figure key={r.id} className={`flex flex-col rounded-3xl p-7 ${i === 1 ? "bg-brand-600 text-white" : "bg-surface text-navy-900"}`}>
                  <div className="flex gap-0.5">{[1, 2, 3, 4, 5].map((k) => <Star key={k} className="h-5 w-5 fill-sun-400 text-sun-400" />)}</div>
                  <blockquote className={`mt-4 flex-1 text-lg leading-relaxed ${i === 1 ? "text-white" : "text-slate-700"}`}>“{r.comment}”</blockquote>
                  <figcaption className="mt-6 flex items-center gap-3">
                    <Avatar name={r.student.name} src={r.student.avatarUrl} size={44} className={i === 1 ? "ring-brand-600" : ""} />
                    <div className="text-sm">
                      <p className="font-bold">{r.student.name}</p>
                      <p className={i === 1 ? "text-brand-100" : "text-slate-500"}>Alumno de {r.teacher.user.name}</p>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ───────── CELULAR ───────── */}
      <section className="overflow-hidden bg-brand-600 text-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl items-center gap-12 px-4 pt-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:pt-0">
          <div className="lg:py-20">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold"><Smartphone className="h-4 w-4" /> También en el celular</span>
            <h2 className={`${H2} mt-4`}>Tu aula entra en el bolsillo</h2>
            <p className="mt-4 max-w-lg text-lg text-brand-100">Entrá a clase desde el navegador del teléfono: video, pizarra con el dedo, chat con fotos y notas de voz. Sin descargar ninguna app.</p>
            <div className="mt-7 grid max-w-lg grid-cols-2 gap-3 text-sm font-semibold">
              {[[CalendarCheck, "Recordatorios de clase"], [QrCode, "Pago con QR"], [Mic, "Notas de voz"], [ShieldCheck, "Conexión segura"]].map(([I, t]) => {
                const Icon = I as typeof Video;
                return <span key={t as string} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-3 ring-1 ring-white/15"><Icon className="h-5 w-5 shrink-0 text-coral-300" /> {t as string}</span>;
              })}
            </div>
          </div>
          <div className="relative flex h-[29rem] justify-center gap-6 sm:h-[33rem]">
            <div className="relative hidden aspect-[4/5] w-56 self-center overflow-hidden rounded-[2rem] sm:block lg:w-64">
              <Photo src={campus} alt="Estudiante sonriente con mochila y auriculares" sizes="260px" />
            </div>
            {/* Teléfono */}
            <div className="relative mt-8 w-[17rem] shrink-0 self-start rounded-[2.6rem] border-[10px] border-navy-950 bg-white text-ink shadow-2xl shadow-black/40">
              <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-navy-950" />
              <div className="px-4 pb-6 pt-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-extrabold">Hola, María</p>
                  <Avatar name="María González" src="/avatars/maria.jpg" size={30} />
                </div>
                <div className="mt-3 overflow-hidden rounded-2xl bg-navy-900 text-white">
                  <div className="relative h-24">
                    <Photo src={subjectPhoto("ingreso")} alt="" sizes="260px" />
                    <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-coral-500 px-1.5 py-0.5 text-[10px] font-bold text-ink">En vivo</span>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-bold">Álgebra · Carlos Méndez</p>
                    <p className="text-xs text-brand-200">Empezó hace 5 min</p>
                    <span className="btn btn-accent btn-sm mt-2 w-full">Entrar al aula</span>
                  </div>
                </div>
                <p className="mt-4 text-xs font-bold text-slate-500">Próximas clases</p>
                {[["Inglés", "Emily Duarte", "/avatars/emily.jpg", "Mañana 17:00"], ["Química", "Laura Torres", "/avatars/laura.jpg", "Vie 09:00"]].map(([m, n, src, w]) => (
                  <div key={m} className="mt-2 flex items-center gap-2.5 rounded-xl bg-surface p-2">
                    <Avatar name={n} src={src} size={32} />
                    <div className="min-w-0 text-xs">
                      <p className="font-bold">{m} · {n}</p>
                      <p className="text-slate-500">{w}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── FAQ ───────── */}
      <section className="bg-white py-20">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className={`${H2} text-navy-900`}>Preguntas frecuentes</h2>
            <p className="mt-3 text-lg text-slate-600">¿No encontrás lo que buscás? Escribinos y te respondemos en el día.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/contacto" className="btn btn-primary"><Mail className="h-4 w-4" /> Contactar a soporte</Link>
              <Link href="/preguntas-frecuentes" className="btn btn-ghost">Todas las preguntas</Link>
            </div>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer items-center justify-between gap-4 text-lg font-bold text-navy-900">
                  {f.q}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-brand-600 transition group-open:rotate-180 group-open:bg-brand-600 group-open:text-white"><ChevronDown className="h-5 w-5" /></span>
                </summary>
                <p className="mt-3 max-w-2xl text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── LLAMADA FINAL ───────── */}
      <section className="bg-white pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 overflow-hidden rounded-[2rem] bg-coral-500 text-ink lg:grid-cols-[1.1fr_1fr]">
            <div className="p-8 sm:p-12">
              <h2 className="text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl sm:leading-[1.05]">Tu próxima clase puede empezar hoy</h2>
              <p className="mt-4 max-w-md text-lg text-ink/80">Registrate gratis, elegí a tu profe y reservá el horario que te quede bien.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/registro-alumno" className="btn bg-navy-900 px-6 py-3 text-white hover:bg-navy-800">Registrarme gratis <ArrowRight className="h-4 w-4" /></Link>
                <Link href={lead ? `/profesor/${lead.slug}` : "/profesores"} className="btn bg-white/70 px-6 py-3 text-ink hover:bg-white">Ver un perfil de profe</Link>
              </div>
            </div>
            <div className="relative min-h-64">
              <Photo src={friends} alt="Tres estudiantes riendo mientras estudian juntos" sizes="(min-width:1024px) 45vw, 95vw" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
