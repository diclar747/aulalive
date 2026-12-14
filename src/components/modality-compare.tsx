import Link from "next/link";
import { Check, Clock, Star, UserRound, Users } from "lucide-react";
import { gs } from "@/lib/format";
import { BREAK_MINUTES, CLASS_MINUTES, GROUP_DISCOUNT_PCT, MIN_CLASS_PRICE, MIN_GROUP_SEAT_PRICE } from "@/lib/pricing";

const INDIVIDUAL = [
  "La atención del profesor es 100% para vos",
  "Se adapta a tu ritmo, tus dudas y tu forma de aprender",
  "Avanzás más rápido: ideal para nivelarte o preparar un examen",
  "Elegís el horario libre que más te convenga",
];

const GROUP = [
  `Pagás el ${100 - GROUP_DISCOUNT_PCT}% del precio de una clase individual`,
  "Aprendés junto a otros alumnos y escuchás sus preguntas",
  "Todos entran con el mismo enlace al aula, en el horario que publica el profesor",
  "La atención se reparte: cada alumno tiene su ritmo, unos más lentos y otros más avanzados",
];

/** Explica la diferencia entre clases individuales y grupales, con la recomendación de AulaLive. */
export function ModalityCompare({ compact = false, showLinks = true }: { compact?: boolean; showLinks?: boolean }) {
  if (compact) {
    return (
      <div className="space-y-3 text-sm">
        <div className="rounded-xl border-2 border-violet-200 bg-violet-50/60 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-navy-900">
            <UserRound className="h-4 w-4 text-violet-600" /> Individual <span className="badge bg-violet-600 px-2 py-0.5 text-[10px] text-white">Recomendada</span>
          </p>
          <p className="mt-1 text-xs text-slate-600">Atención 100% para vos y a tu ritmo. Por eso cuesta un poco más.</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-navy-900">
            <Users className="h-4 w-4 text-sky-600" /> Grupal <span className="badge bg-sky-100 px-2 py-0.5 text-[10px] text-sky-800">{GROUP_DISCOUNT_PCT}% más barata</span>
          </p>
          <p className="mt-1 text-xs text-slate-600">Varios alumnos con el mismo enlace; la atención del profe se reparte entre todos.</p>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="h-3.5 w-3.5" /> Todas las clases duran {CLASS_MINUTES} minutos.{" "}
          <Link href="/politicas" className="font-semibold text-brand-700 hover:underline">Políticas</Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <article className="relative flex flex-col rounded-2xl border-2 border-violet-300 bg-white p-6 shadow-sm">
          <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-xs font-bold text-white">
            <Star className="h-3 w-3 fill-white" /> Recomendada
          </span>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><UserRound className="h-5 w-5" /></span>
            <div>
              <h3 className="text-lg font-bold text-navy-900">Clase individual</h3>
              <p className="text-sm text-slate-500">desde <b className="text-navy-900">{gs(MIN_CLASS_PRICE)}</b> por clase</p>
            </div>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-700">
            {INDIVIDUAL.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" /> {x}</li>)}
          </ul>
          <p className="mt-4 rounded-xl bg-violet-50 p-3 text-xs text-violet-900">
            Cuesta un poco más porque el profesor dedica toda la clase a tu situación. Es la opción que más recomendamos para aprender de verdad.
          </p>
          {showLinks && <Link href="/profesores?modalidad=individual" className="btn btn-primary mt-4 self-start">Buscar clase individual</Link>}
        </article>

        <article className="flex flex-col rounded-2xl border border-sky-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-700"><Users className="h-5 w-5" /></span>
            <div>
              <h3 className="text-lg font-bold text-navy-900">Clase grupal</h3>
              <p className="text-sm text-slate-500">desde <b className="text-navy-900">{gs(MIN_GROUP_SEAT_PRICE)}</b> por alumno · {GROUP_DISCOUNT_PCT}% menos</p>
            </div>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-700">
            {GROUP.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" /> {x}</li>)}
          </ul>
          <p className="mt-4 rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
            Ideal para repasar, practicar o talleres. Si necesitás que te expliquen a tu ritmo, te conviene la clase individual.
          </p>
          {showLinks && <Link href="/clases-grupales" className="btn btn-outline mt-4 self-start">Ver clases grupales</Link>}
        </article>
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm text-slate-500">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Todas las clases duran <b className="text-navy-900">{CLASS_MINUTES} minutos</b>: el profesor tiene {BREAK_MINUTES} minutos de receso antes de su siguiente
          clase. Pagás por adelantado al reservar. <Link href="/politicas" className="font-semibold text-brand-700 hover:underline">Leé las políticas del servicio</Link>.
        </span>
      </p>
    </div>
  );
}
