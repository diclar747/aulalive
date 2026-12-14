import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { db } from "@/lib/db";
import { gs } from "@/lib/format";
import { SubjectIcon } from "@/components/ui";
import { SubjectCover } from "@/components/subject-cover";
import { areaWords, isConsultation } from "@/lib/areas";
import { abs, ldJson, OG_BASE } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Clases y consultas online por materia en Paraguay",
  description:
    "Todas las áreas de AulaLive: matemáticas, idiomas, programación, ingreso universitario, cocina, repostería, maquillaje y más. También consultas online con psicólogos, orientadores de pareja y familia, abogados y asesores de negocios de Paraguay.",
  keywords: [
    "cursos online Paraguay", "materias clases particulares", "clases online por materia", "clases de cocina online", "clases de repostería online",
    "clases de maquillaje online", "psicólogo online Paraguay", "terapia de pareja online", "abogado online Paraguay", "asesoría de negocios Paraguay",
  ],
  alternates: { canonical: "/materias" },
  openGraph: { ...OG_BASE, url: "/materias", title: "Clases y consultas online · AulaLive" },
};

type SubjectRow = Prisma.SubjectGetPayload<{
  include: { services: { select: { price: true; teacherId: true; modality: true } } };
}>;

export default async function SubjectsPage() {
  const subjects = await db.subject.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
    include: { services: { where: { active: true, teacher: { status: "APPROVED" } }, select: { price: true, teacherId: true, modality: true } } },
  });

  // Agrupa por categoría respetando el orden del catálogo; las consultas con profesionales van en su propia sección
  const groups = new Map<string, SubjectRow[]>();
  for (const s of subjects) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);
  const classGroups = [...groups].filter(([c]) => !isConsultation(c));
  const consultGroups = [...groups].filter(([c]) => isConsultation(c));

  return (
    <div className="bg-surface">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Clases y consultas de AulaLive",
            itemListElement: subjects.map((s, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: abs(`/materias/${s.slug}`),
              name: `${areaWords(s.category).Plural} de ${s.name} online`,
            })),
          }),
        }}
      />
      <div className="bg-navy-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">Clases y consultas online</h1>
          <p className="mt-3 max-w-2xl text-lg text-brand-100">
            Aprendé lo que quieras con profesores verificados, o consultá con psicólogos, abogados y asesores profesionales. Todo en vivo y desde tu casa.
          </p>
          <nav aria-label="Categorías" className="mt-6 flex flex-wrap gap-2">
            {[...classGroups, ...consultGroups].map(([c]) => (
              <a key={c} href={`#${anchor(c)}`} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-white ring-1 ring-white/15 hover:bg-white/20">
                {c}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        {classGroups.map(([category, rows]) => (
          <CategorySection key={category} category={category} rows={rows} />
        ))}

        {consultGroups.length > 0 && (
          <div className="rounded-[2rem] bg-white p-5 ring-1 ring-slate-200/70 sm:p-8">
            <p className="flex items-center gap-2 text-sm font-bold text-brand-600"><BadgeCheck className="h-4 w-4" /> Consultas con profesionales</p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-navy-900">¿Necesitás ayuda o un consejo profesional?</h2>
            <p className="mt-2 max-w-3xl text-slate-600">
              Psicólogos y orientadores para vos, tu pareja o tu familia, con principios y valores; abogados matriculados para tus consultas legales; y asesores para crear
              o hacer crecer tu empresa. Consultas privadas de 50 minutos, por videollamada y con pago por adelantado.
            </p>
            <div className="mt-8 space-y-12">
              {consultGroups.map(([category, rows]) => (
                <CategorySection key={category} category={category} rows={rows} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function anchor(category: string) {
  return category.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
}

function CategorySection({ category, rows }: { category: string; rows: SubjectRow[] }) {
  const w = areaWords(category);
  return (
    <section id={anchor(category)} className="scroll-mt-24">
      <h2 className="text-2xl font-bold text-navy-900">{category}</h2>
      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((s) => {
          const teachers = new Set(s.services.map((x) => x.teacherId)).size;
          const individual = s.services.filter((x) => x.modality === "INDIVIDUAL");
          const min = individual.length ? Math.min(...individual.map((x) => x.price)) : null;
          return (
            <Link
              key={s.id}
              href={`/materias/${s.slug}`}
              className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 transition hover:-translate-y-1 hover:shadow-2xl hover:shadow-navy-900/15"
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                <SubjectCover
                  slug={s.slug}
                  icon={s.icon}
                  color={s.color}
                  alt={`${w.Plural} de ${s.name} online`}
                  sizes="(min-width:1024px) 24vw, (min-width:640px) 48vw, 95vw"
                  className="transition duration-500 group-hover:scale-105"
                />
                <span className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-lg" style={{ color: s.color }}>
                  <SubjectIcon icon={s.icon} className="h-5.5 w-5.5" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-lg font-bold text-navy-900">{s.name}</p>
                <p className="mt-2 text-sm text-slate-600">{s.description}</p>
                <div className="mt-auto flex items-center justify-between pt-4 text-sm">
                  <span className="text-slate-500">
                    {teachers > 0 ? `${teachers} ${teachers === 1 ? w.pro : w.pros}` : "Próximamente"}
                    {min ? <> · desde <b className="text-navy-900">{gs(min)}</b></> : null}
                  </span>
                  <ArrowRight className="h-4 w-4 text-brand-600 transition group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
