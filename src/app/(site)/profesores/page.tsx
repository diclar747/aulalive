import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { db } from "@/lib/db";
import { searchTeachers } from "@/lib/catalog";
import { TeacherCard } from "@/components/teacher-card";
import { EmptyState } from "@/components/ui";

export async function generateMetadata(props: PageProps<"/profesores">): Promise<Metadata> {
  const sp = await props.searchParams;
  const materia = typeof sp.materia === "string" ? sp.materia : "";
  const filtered = Object.keys(sp).length > 0;
  const subject = materia ? await db.subject.findFirst({ where: { slug: materia, active: true }, select: { name: true, slug: true } }) : null;
  const title = subject ? `Profesores de ${subject.name} online en Paraguay` : "Profesores particulares online en Paraguay";
  const description = subject
    ? `Encontrá profesores particulares de ${subject.name} verificados en AulaLive. Compará precios en guaraníes, reseñas y horarios, y reservá tu clase online en vivo.`
    : "Encontrá tu profesor particular ideal: matemáticas, física, química, inglés, portugués, programación, ingreso a la UNA y más. Profesores verificados de Paraguay, precios en guaraníes, reseñas reales y horarios disponibles.";
  return {
    title,
    description,
    keywords: ["profesores particulares Paraguay", "profesor particular online", "buscar profesor particular", "profesores verificados", "clases particulares Asunción", ...(subject ? [`profesor de ${subject.name.toLowerCase()}`, `clases de ${subject.name.toLowerCase()} online`] : [])],
    openGraph: { ...OG_BASE, url: "/profesores", title: `${title} · AulaLive`, description },
    // Las búsquedas con filtros no se indexan: la página principal de cada materia es /materias/<materia>
    ...(filtered ? { robots: { index: false, follow: true } } : { alternates: { canonical: "/profesores" } }),
  };
}

export default async function TeachersPage(props: PageProps<"/profesores">) {
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const filters = { q: str("q"), materia: str("materia"), modalidad: str("modalidad"), nivel: str("nivel"), orden: str("orden"), max: Number(str("max")) || undefined };
  const [subjects, teachers] = await Promise.all([db.subject.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }), searchTeachers(filters)]);
  const current = subjects.find((s) => s.slug === filters.materia);

  return (
    <div className="bg-surface">
      <div className="bg-navy-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">{current ? `Profesores de ${current.name}` : "Encontrá tu profesor ideal"}</h1>
          <p className="mt-1 text-brand-100">{teachers.length} profesores verificados disponibles</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/profesores" className={`badge px-3 py-1.5 text-xs ${!filters.materia ? "bg-coral-500 text-ink" : "bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20"}`}>Todas</Link>
            {subjects.map((s) => (
              <Link key={s.id} href={`/profesores?materia=${s.slug}`} className={`badge px-3 py-1.5 text-xs ${filters.materia === s.slug ? "bg-coral-500 text-ink" : "bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20"}`}>
                {s.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[260px_1fr]">
        <form className="card h-fit space-y-4 p-5 lg:sticky lg:top-20">
          <p className="flex items-center gap-2 font-bold text-navy-900"><SlidersHorizontal className="h-4 w-4" /> Filtros</p>
          <div>
            <label className="label" htmlFor="q">Buscar</label>
            <input id="q" name="q" defaultValue={filters.q} placeholder="Nombre, tema…" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="materia">Materia</label>
            <select id="materia" name="materia" defaultValue={filters.materia} className="input">
              <option value="">Todas</option>
              {subjects.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="nivel">Nivel</label>
            <select id="nivel" name="nivel" defaultValue={filters.nivel} className="input">
              <option value="">Todos</option>
              {["Primaria", "Secundaria", "Ingreso", "Universidad", "Principiante", "Intermedio", "Avanzado"].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="modalidad">Modalidad</label>
            <select id="modalidad" name="modalidad" defaultValue={filters.modalidad} className="input">
              <option value="">Todas</option>
              <option value="individual">Individual</option>
              <option value="grupal">Grupal</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="max">Precio máximo (Gs.)</label>
            <select id="max" name="max" defaultValue={filters.max ? String(filters.max) : ""} className="input">
              <option value="">Sin límite</option>
              {[80000, 100000, 120000, 150000, 200000].map((v) => <option key={v} value={v}>Hasta Gs. {v.toLocaleString("es-PY")}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="orden">Ordenar por</label>
            <select id="orden" name="orden" defaultValue={filters.orden} className="input">
              <option value="">Recomendados</option>
              <option value="precio">Menor precio</option>
              <option value="resenas">Más reseñas</option>
              <option value="experiencia">Más experiencia</option>
            </select>
          </div>
          <button className="btn btn-primary w-full">Aplicar filtros</button>
        </form>
        <div>
          {teachers.length === 0 ? (
            <EmptyState title="No encontramos profesores con esos filtros" text="Probá con otra materia o quitá algún filtro." action={<Link href="/profesores" className="btn btn-outline">Limpiar filtros</Link>} />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{teachers.map((t) => <TeacherCard key={t.slug} t={t} />)}</div>
          )}
        </div>
      </div>
    </div>
  );
}
