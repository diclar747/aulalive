import Link from "next/link";
import { AlertTriangle, Clock, Globe2, Info, Pencil, Plus, Users, UserRound } from "lucide-react";
import type { Subject, TeacherService } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { gs } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/form";
import { Badge, EmptyState, PageHeader, SubjectIcon } from "@/components/ui";
import { saveServiceAction, toggleServiceAction } from "@/app/actions/teacher";

const PRICE_UNIT_LABEL = { PER_CLASS: "por clase", PER_HOUR: "por hora", PER_PARTICIPANT: "por participante" } as const;

export default async function TeacherServicesPage() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id }, include: { subjects: { select: { id: true } } } });
  if (!teacher) return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte." />;

  const [services, subjects, settings] = await Promise.all([
    db.teacherService.findMany({
      where: { teacherId: teacher.id },
      include: { subject: true, _count: { select: { bookings: { where: { status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] } } } } } },
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    }),
    db.subject.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
  ]);
  const approved = teacher.status === "APPROVED";
  const teacherPct = 100 - settings.commissionPct;
  const mine = new Set(teacher.subjects.map((x) => x.id));

  return (
    <div>
      <PageHeader title="Servicios y tarifas" subtitle="Definí qué enseñás, cuánto dura cada clase y cuánto cobrás" />

      {!approved && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-sm">
            Ya podés cargar tus servicios y precios. Se mostrarán a los alumnos cuando tu perfil esté aprobado.{" "}
            <Link href="/panel/profesor/perfil" className="font-semibold underline">Revisá el estado de tu perfil</Link>.
          </p>
        </div>
      )}

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-sm text-brand-900">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
        <p>
          Recibís el <strong>{teacherPct}%</strong> de cada clase completada (comisión AulaLive {settings.commissionPct}%). Los cambios de precio aplican solo a
          reservas nuevas: las clases ya reservadas conservan el precio con el que fueron pagadas.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {services.length === 0 && (
            <EmptyState title="Todavía no tenés servicios" text="Creá tu primer servicio para que los alumnos puedan reservarte." />
          )}
          {services.map((s) => (
            <article key={s.id} className={`card p-5 ${s.active ? "" : "opacity-75"}`}>
              <div className="flex flex-wrap items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: s.subject.color }}>
                  <SubjectIcon icon={s.subject.icon} className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-navy-900">{s.title}</h3>
                    {!s.active ? <Badge tone="gray">Inactivo</Badge> : approved ? <Badge tone="green">Activo</Badge> : <Badge tone="amber">Visible al aprobarte</Badge>}
                    {s.modality === "GROUP" ? (
                      <Badge tone="blue"><Users className="h-3 w-3" /> Grupal · {s.minSeats}–{s.maxSeats} alumnos</Badge>
                    ) : (
                      <Badge tone="violet"><UserRound className="h-3 w-3" /> Individual</Badge>
                    )}
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{s.subject.name}</span>
                    <span>{s.level}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {s.durationMin} min</span>
                    <span className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> {s.language}</span>
                    <span>{s._count.bookings} reserva{s._count.bookings === 1 ? "" : "s"}</span>
                  </p>
                  {s.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{s.description}</p>}
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-navy-900">{gs(s.price)}</p>
                  <p className="text-xs text-slate-500">{PRICE_UNIT_LABEL[s.priceUnit]}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-4">
                <details className="group w-full">
                  <summary className="btn btn-ghost btn-sm inline-flex cursor-pointer list-none">
                    <Pencil className="h-4 w-4" /> Editar
                  </summary>
                  <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                    <ServiceForm service={s} subjects={subjects} mine={mine} />
                  </div>
                </details>
                <ActionForm action={toggleServiceAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                  {s.active ? (
                    <SubmitButton className="btn btn-outline btn-sm" pendingText="…">Desactivar</SubmitButton>
                  ) : (
                    <SubmitButton className="btn btn-success btn-sm" pendingText="…">Activar</SubmitButton>
                  )}
                </ActionForm>
              </div>
            </article>
          ))}
        </div>

        <aside>
          <section className="card p-5">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-navy-900"><Plus className="h-5 w-5 text-brand-600" /> Nuevo servicio</h2>
            <ServiceForm subjects={subjects} mine={mine} compact />
          </section>
        </aside>
      </div>
    </div>
  );
}

function ServiceForm({ service, subjects, mine, compact = false }: { service?: TeacherService; subjects: Subject[]; mine: Set<string>; compact?: boolean }) {
  const own = subjects.filter((s) => mine.has(s.id));
  const others = subjects.filter((s) => !mine.has(s.id));
  const p = service ? `edit-${service.id}` : "new";
  return (
    <ActionForm action={saveServiceAction} className={`grid grid-cols-1 gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-title`}>Título</label>
        <input id={`${p}-title`} name="title" className="input" required minLength={5} maxLength={100} defaultValue={service?.title} placeholder="Ej.: Matemáticas para el ingreso" />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-subject`}>Materia</label>
        <select id={`${p}-subject`} name="subjectId" className="input" required defaultValue={service?.subjectId ?? ""}>
          <option value="" disabled>Seleccioná</option>
          {own.length > 0 ? (
            <>
              <optgroup label="Tus materias">
                {own.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
              <optgroup label="Otras materias">
                {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            </>
          ) : (
            subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)
          )}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-level`}>Nivel</label>
        <input id={`${p}-level`} name="level" className="input" required defaultValue={service?.level ?? "Todos los niveles"} />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-language`}>Idioma</label>
        <input id={`${p}-language`} name="language" className="input" required defaultValue={service?.language ?? "Español"} />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-duration`}>Duración</label>
        <select id={`${p}-duration`} name="durationMin" className="input" defaultValue={String(service?.durationMin ?? 60)}>
          {[30, 45, 60, 90].map((d) => <option key={d} value={d}>{d} minutos</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-modality`}>Modalidad</label>
        <select id={`${p}-modality`} name="modality" className="input" defaultValue={service?.modality ?? "INDIVIDUAL"}>
          <option value="INDIVIDUAL">Individual (1 a 1)</option>
          <option value="GROUP">Grupal</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-priceUnit`}>Unidad de precio</label>
        <select id={`${p}-priceUnit`} name="priceUnit" className="input" defaultValue={service?.priceUnit ?? "PER_CLASS"}>
          <option value="PER_CLASS">Por clase</option>
          <option value="PER_HOUR">Por hora</option>
          <option value="PER_PARTICIPANT">Por participante (grupal)</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-price`}>Precio (Gs.)</label>
        <input id={`${p}-price`} name="price" className="input" inputMode="numeric" required defaultValue={service?.price ?? ""} placeholder="150000" />
        <p className="mt-1 text-xs text-slate-500">Monto entero en guaraníes, sin decimales. Las clases grupales siempre se cobran por participante.</p>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-min`}>Cupo mínimo (grupal)</label>
        <input id={`${p}-min`} name="minSeats" type="number" min={1} max={50} className="input" defaultValue={service?.minSeats ?? 2} />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-max`}>Cupo máximo (grupal)</label>
        <input id={`${p}-max`} name="maxSeats" type="number" min={1} max={50} className="input" defaultValue={service?.maxSeats ?? 8} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-desc`}>Descripción</label>
        <textarea id={`${p}-desc`} name="description" rows={3} maxLength={2000} className="input" defaultValue={service?.description} placeholder="Qué vas a trabajar en la clase, metodología, materiales…" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-req`}>Requisitos (opcional)</label>
        <input id={`${p}-req`} name="requirements" maxLength={1000} className="input" defaultValue={service?.requirements} placeholder="Ej.: calculadora científica, conocimientos de álgebra básica" />
      </div>
      {service && (
        <p className="text-xs text-slate-500 sm:col-span-2">El nuevo precio aplica solo a reservas futuras; las ya pagadas no cambian.</p>
      )}
      <div className="sm:col-span-2">
        <SubmitButton className="btn btn-primary w-full sm:w-auto" pendingText="Guardando…">
          {service ? "Guardar cambios" : "Publicar servicio"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
