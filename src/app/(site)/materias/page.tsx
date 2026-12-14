import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { gs } from "@/lib/format";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { SubjectIcon } from "@/components/ui";
import { subjectPhoto } from "@/lib/subject-photos";
import { abs, ldJson, OG_BASE } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Cursos y clases online por materia en Paraguay",
  description: "Todas las materias de AulaLive: matemáticas, física, química, biología, inglés, portugués, guaraní, alemán, programación, Excel, contabilidad, ingreso universitario, apoyo escolar y más. Clases particulares online en vivo con profesores de Paraguay.",
  keywords: ["cursos online Paraguay", "materias clases particulares", "clases online por materia", "cursos en línea Paraguay", "clases de apoyo escolar", "preparación ingreso universitario", "cursos de idiomas Paraguay"],
  alternates: { canonical: "/materias" },
  openGraph: { ...OG_BASE, url: "/materias", title: "Cursos y clases online por materia · AulaLive" },
};

export default async function SubjectsPage() {
  const subjects = await db.subject.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
    include: { services: { where: { active: true, teacher: { status: "APPROVED" } }, select: { price: true, teacherId: true, modality: true } } },
  });
  return (
    <div className="bg-surface">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Materias de AulaLive",
            itemListElement: subjects.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/materias/${s.slug}`), name: `Clases de ${s.name} online` })),
          }),
        }}
      />
      <div className="bg-navy-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">Cursos y clases online por materia</h1>
          <p className="mt-3 max-w-xl text-lg text-brand-100">Elegí una disciplina y encontrá profesores verificados con horarios disponibles esta semana.</p>
        </div>
      </div>
      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-5 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {subjects.map((s) => {
          const teachers = new Set(s.services.map((x) => x.teacherId)).size;
          const individual = s.services.filter((x) => x.modality === "INDIVIDUAL");
          const min = individual.length ? Math.min(...individual.map((x) => x.price)) : null;
          return (
            <Link key={s.id} href={`/materias/${s.slug}`} className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 transition hover:-translate-y-1 hover:shadow-2xl hover:shadow-navy-900/15">
              <div className="relative aspect-[16/10] overflow-hidden">
                <Image src={subjectPhoto(s.slug)} alt={`Clases de ${s.name} online`} placeholder="blur" sizes="(min-width:1024px) 24vw, (min-width:640px) 48vw, 95vw" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-lg" style={{ color: s.color }}>
                  <SubjectIcon icon={s.icon} className="h-5.5 w-5.5" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-semibold text-brand-600">{s.category}</p>
                <p className="mt-0.5 text-lg font-bold text-navy-900">{s.name}</p>
                <p className="mt-2 text-sm text-slate-600">{s.description}</p>
                <div className="mt-auto flex items-center justify-between pt-4 text-sm">
                  <span className="text-slate-500">{teachers} {teachers === 1 ? "profesor" : "profesores"}{min ? <> · desde <b className="text-navy-900">{gs(min)}</b></> : " · Próximamente"}</span>
                  <ArrowRight className="h-4 w-4 text-brand-600 transition group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
