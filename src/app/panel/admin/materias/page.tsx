import type { Subject } from "@prisma/client";
import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { deleteSubjectAction, saveSubjectAction, toggleSubjectActiveAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge, EmptyState, PageHeader, SubjectIcon } from "@/components/ui";

export const metadata = { title: "Materias · Panel de Administración" };

const ICONS: { value: string; label: string }[] = [
  { value: "calculator", label: "Calculadora" },
  { value: "atom", label: "Átomo" },
  { value: "flask", label: "Laboratorio" },
  { value: "globe", label: "Globo / idiomas" },
  { value: "code", label: "Código" },
  { value: "music", label: "Música" },
  { value: "palette", label: "Arte" },
  { value: "sigma", label: "Sigma" },
  { value: "dna", label: "ADN" },
  { value: "landmark", label: "Historia" },
  { value: "pen", label: "Escritura" },
  { value: "book", label: "Libro" },
  { value: "brain", label: "Psicología" },
  { value: "heart", label: "Pareja" },
  { value: "heart-handshake", label: "Noviazgo" },
  { value: "house", label: "Familia" },
  { value: "scale", label: "Balanza / leyes" },
  { value: "gavel", label: "Martillo / justicia" },
  { value: "baby", label: "Niñez" },
  { value: "briefcase", label: "Maletín / trabajo" },
  { value: "rocket", label: "Emprendimiento" },
  { value: "trending", label: "Finanzas" },
  { value: "building", label: "Empresa" },
  { value: "chef", label: "Cocina" },
  { value: "cake", label: "Repostería" },
  { value: "sandwich", label: "Rotisería" },
  { value: "sparkles", label: "Maquillaje" },
  { value: "brush", label: "Belleza" },
];

function SubjectFields({ s, categories }: { s?: Subject; categories: string[] }) {
  const p = s?.id ?? "new";
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="lg:col-span-2">
        <label className="label" htmlFor={`name-${p}`}>Nombre *</label>
        <input id={`name-${p}`} name="name" required minLength={2} maxLength={80} defaultValue={s?.name} className="input" placeholder="Ej.: Matemáticas" />
      </div>
      <div className="lg:col-span-2">
        <label className="label" htmlFor={`cat-${p}`}>Categoría *</label>
        <input id={`cat-${p}`} name="category" required minLength={2} maxLength={60} defaultValue={s?.category} list="subject-categories" className="input" placeholder="Ej.: Ciencias exactas" />
      </div>
      {s ? (
        <div className="lg:col-span-2">
          <label className="label" htmlFor={`slug-${p}`}>Slug (URL)</label>
          <input id={`slug-${p}`} name="slug" defaultValue={s.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" className="input font-mono text-xs" />
        </div>
      ) : (
        <div className="lg:col-span-2">
          <p className="label">Slug (URL)</p>
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">Se genera automáticamente a partir del nombre.</p>
        </div>
      )}
      <div className="sm:col-span-2 lg:col-span-6">
        <label className="label" htmlFor={`desc-${p}`}>Descripción</label>
        <textarea id={`desc-${p}`} name="description" rows={2} maxLength={500} defaultValue={s?.description} className="input" />
      </div>
      <div className="lg:col-span-2">
        <label className="label" htmlFor={`icon-${p}`}>Ícono</label>
        <select id={`icon-${p}`} name="icon" defaultValue={s?.icon ?? "book"} className="input">
          {ICONS.map((i) => <option key={i.value} value={i.value}>{i.label} ({i.value})</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`color-${p}`}>Color</label>
        <input id={`color-${p}`} name="color" type="color" defaultValue={s?.color ?? "#5b3df5"} className="input h-[42px] cursor-pointer !p-1" />
      </div>
      <div>
        <label className="label" htmlFor={`order-${p}`}>Orden</label>
        <input id={`order-${p}`} name="sortOrder" type="number" min={0} max={9999} step={1} defaultValue={s?.sortOrder ?? 0} className="input" />
      </div>
      <div className="flex items-end lg:col-span-2">
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700">
          <input type="checkbox" name="active" defaultChecked={s ? s.active : true} className="h-4 w-4 accent-brand-600" />
          Activa (visible en el marketplace)
        </label>
      </div>
      {categories.length > 0 && (
        <datalist id="subject-categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
      )}
    </div>
  );
}

export default async function SubjectsAdminPage() {
  const me = await requireUser(ADMIN_ROLES);
  const manage = can.manageTeachers(me.role);
  const subjects = await db.subject.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { services: true } } },
  });
  const categories = [...new Set(subjects.map((s) => s.category))].sort();

  return (
    <>
      <PageHeader title="Materias" subtitle="Catálogo de materias y categorías del marketplace" />
      {!manage && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Modo solo lectura: solo Super Admin o Moderadores pueden editar el catálogo.</p>
      )}

      {manage && (
        <section className="card mb-6 p-5">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-navy-900"><Plus className="h-5 w-5 text-brand-600" />Nueva materia</h2>
          <ActionForm action={saveSubjectAction}>
            <SubjectFields categories={categories} />
            <div className="mt-4 flex justify-end">
              <SubmitButton>Crear materia</SubmitButton>
            </div>
          </ActionForm>
        </section>
      )}

      {subjects.length === 0 ? (
        <EmptyState title="Todavía no hay materias" text="Creá la primera materia para que los profesores puedan publicar servicios." />
      ) : (
        <section className="card">
          <div className="overflow-x-auto">
            <table className="table min-w-[820px]">
              <thead>
                <tr>
                  <th>Materia</th>
                  <th>Categoría</th>
                  <th>Slug</th>
                  <th>Servicios</th>
                  <th>Orden</th>
                  <th>Estado</th>
                  {manage && <th className="text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id} className="align-top">
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: s.color }}>
                          <SubjectIcon icon={s.icon} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-navy-900">{s.name}</p>
                          {s.description && <p className="max-w-[260px] truncate text-xs text-slate-500" title={s.description}>{s.description}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-600">{s.category}</td>
                    <td className="font-mono text-xs text-slate-500">{s.slug}</td>
                    <td>{s._count.services}</td>
                    <td>{s.sortOrder}</td>
                    <td>{s.active ? <Badge tone="green">Activa</Badge> : <Badge tone="gray">Inactiva</Badge>}</td>
                    {manage && (
                      <td>
                        <div className="flex flex-wrap items-start justify-end gap-2">
                          <ActionForm action={toggleSubjectActiveAction}>
                            <input type="hidden" name="subjectId" value={s.id} />
                            <SubmitButton className="btn btn-ghost btn-sm" pendingText="…">
                              <Power className="h-4 w-4" />{s.active ? "Desactivar" : "Activar"}
                            </SubmitButton>
                          </ActionForm>
                          {s._count.services === 0 && (
                            <ActionForm action={deleteSubjectAction}>
                              <input type="hidden" name="subjectId" value={s.id} />
                              <SubmitButton className="btn btn-ghost btn-sm text-rose-600" pendingText="…">
                                <Trash2 className="h-4 w-4" />Eliminar
                              </SubmitButton>
                            </ActionForm>
                          )}
                        </div>
                        <details className="mt-2">
                          <summary className="btn btn-outline btn-sm ml-auto flex w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"><Pencil className="h-4 w-4" />Editar</summary>
                          <div className="mt-3 w-[min(720px,80vw)] rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-lg">
                            <ActionForm action={saveSubjectAction}>
                              <SubjectFields s={s} categories={[]} />
                              <div className="mt-4 flex justify-end">
                                <SubmitButton className="btn btn-primary btn-sm">Guardar cambios</SubmitButton>
                              </div>
                            </ActionForm>
                          </div>
                        </details>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            Las materias con servicios asociados no se pueden eliminar: desactivalas para ocultarlas del marketplace.
          </p>
        </section>
      )}
    </>
  );
}
