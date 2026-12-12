import Link from "next/link";
import { BadgeCheck, Clock, Languages, MapPin, Star } from "lucide-react";
import { Avatar, SubjectIcon } from "./ui";
import { fmtTime, fmtWeekday, gs } from "@/lib/format";

export type TeacherCardData = {
  slug: string;
  name: string;
  avatarUrl?: string | null;
  headline: string;
  city: string;
  languages: string;
  levels: string;
  ratingAvg: number;
  ratingCount: number;
  minPrice: number | null;
  subjects: { name: string; icon: string; color: string }[];
  nextSlots?: string[];
};

export function TeacherCard({ t }: { t: TeacherCardData }) {
  return (
    <Link href={`/profesor/${t.slug}`} className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 transition hover:-translate-y-1 hover:shadow-2xl hover:shadow-navy-900/15">
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-brand-600 to-electric-500">
        {t.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotos de perfil subidas por el profe
          <img src={t.avatarUrl} alt={`Foto de ${t.name}`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <span className="flex h-full items-center justify-center"><Avatar name={t.name} size={96} className="ring-4 ring-white/30" /></span>
        )}
        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-navy-900 shadow">
          <Star className="h-3.5 w-3.5 fill-sun-400 text-sun-400" /> {t.ratingAvg.toFixed(1)} <span className="font-medium text-slate-500">({t.ratingCount})</span>
        </span>
        {t.minPrice != null && (
          <span className="absolute bottom-3 right-3 rounded-xl bg-navy-900/90 px-3 py-1.5 text-right text-white backdrop-blur">
            <span className="block text-[10px] font-medium text-brand-200">desde</span>
            <span className="text-sm font-extrabold">{gs(t.minPrice)}</span>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="flex items-center gap-1.5 text-lg font-bold text-navy-900">
          {t.name} <BadgeCheck className="h-5 w-5 text-brand-600" aria-label="Verificado" />
        </p>
        <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{t.headline}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {t.subjects.map((s) => (
            <span key={s.name} className="badge bg-surface text-slate-700 ring-1 ring-slate-200/70">
              <span style={{ color: s.color }}><SubjectIcon icon={s.icon} className="h-3 w-3" /></span>
              {s.name}
            </span>
          ))}
        </div>
        <div className="mt-3 space-y-1 text-xs text-slate-500">
          <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {t.city || "Paraguay"} · {t.levels || "Todos los niveles"}</p>
          <p className="flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" /> {t.languages}</p>
        </div>
        {t.nextSlots && t.nextSlots.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-brand-600" />
            {t.nextSlots.map((s) => (
              <span key={s} className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                {fmtWeekday(s).split(",")[0]} {fmtTime(s)}
              </span>
            ))}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="text-sm font-semibold text-brand-600 group-hover:underline">Ver perfil</span>
          <span className="btn btn-primary btn-sm">Reservar clase</span>
        </div>
      </div>
    </Link>
  );
}
