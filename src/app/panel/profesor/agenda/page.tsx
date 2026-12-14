import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarOff, CalendarPlus, Clock, Info, Plus, Trash2, Users, X } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { WEEKDAYS, fmtDate, fmtDateTime, fmtTime, gs, minutesToHHMM } from "@/lib/format";
import { localDay } from "@/lib/time";
import { ActionForm, SubmitButton } from "@/components/form";
import { BREAK_MINUTES, CLASS_MINUTES, SLOT_MINUTES } from "@/lib/pricing";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import {
  addAvailabilityAction, addExceptionAction, deleteAvailabilityAction, deleteExceptionAction, scheduleGroupClassAction,
} from "@/app/actions/teacher";

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Turnos de 50 min (cada 60) que entran en un rango de disponibilidad. */
function turns(startMinute: number, endMinute: number) {
  return endMinute - startMinute < CLASS_MINUTES ? 0 : Math.floor((endMinute - startMinute - CLASS_MINUTES) / SLOT_MINUTES) + 1;
}

function isoDay(d: { year: number; month: number; day: number }) {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

export default async function TeacherAgendaPage() {
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id } });
  if (!teacher) return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte." />;

  const now = new Date();
  const [rules, exceptions, groupServices, groupClasses] = await Promise.all([
    db.availability.findMany({ where: { teacherId: teacher.id }, orderBy: [{ weekday: "asc" }, { startMinute: "asc" }] }),
    db.availabilityException.findMany({ where: { teacherId: teacher.id, endAt: { gt: now } }, orderBy: { startAt: "asc" }, take: 50 }),
    db.teacherService.findMany({ where: { teacherId: teacher.id, modality: "GROUP", active: true }, orderBy: { title: "asc" } }),
    db.booking.findMany({
      where: { teacherId: teacher.id, modality: "GROUP", status: { in: ["CONFIRMED", "IN_PROGRESS"] }, endAt: { gt: now } },
      orderBy: { startAt: "asc" },
      take: 20,
      include: { _count: { select: { attendees: { where: { status: "PAID" } } } } },
    }),
  ]);

  const today = isoDay(localDay(now, 0));
  const tomorrow = isoDay(localDay(now, 1));
  const approved = teacher.status === "APPROVED";
  const weeklyTurns = rules.reduce((a, r) => a + turns(r.startMinute, r.endMinute), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi agenda"
        subtitle="Horarios en hora de Asunción. Los alumnos solo pueden reservar dentro de tu disponibilidad."
        actions={<Badge tone="violet"><Clock className="h-3 w-3" /> {weeklyTurns} turno{weeklyTurns === 1 ? "" : "s"} de {CLASS_MINUTES} min por semana</Badge>}
      />

      {!approved && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Podés preparar tu disponibilidad, pero los alumnos podrán reservarte recién cuando tu perfil esté aprobado.{" "}
            <Link href="/panel/profesor/perfil" className="font-semibold underline">Ver estado del perfil</Link>
          </p>
        </div>
      )}

      {/* Disponibilidad semanal */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><CalendarClock className="h-5 w-5 text-brand-600" /> Disponibilidad semanal</h2>
          <p className="text-xs text-slate-500">Anticipación mínima para reservar: {teacher.minNoticeHours} h (editable en “Mi perfil”)</p>
        </div>
        <div className="mb-4 flex items-start gap-2 rounded-xl bg-brand-50/60 p-3 text-xs text-brand-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <p>
            Cada clase dura <b>{CLASS_MINUTES} minutos</b> y los turnos empiezan cada hora desde el inicio del rango (ej.: de 08:00 a 12:00 → 08:00, 09:00, 10:00 y
            11:00). Los {BREAK_MINUTES} minutos restantes son tu receso. Cuando un alumno reserva una clase individual, ese turno ya no se ofrece a nadie más; en una
            clase grupal, en cambio, se inscriben varios alumnos en el mismo horario.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {WEEK_ORDER.map((wd) => {
            const dayRules = rules.filter((r) => r.weekday === wd);
            return (
              <div key={wd} className="flex flex-col rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold text-navy-900">{WEEKDAYS[wd]}</p>
                  {dayRules.length === 0 && <span className="text-xs text-slate-400">Sin horarios</span>}
                </div>
                <ul className="mb-3 space-y-2">
                  {dayRules.map((r) => (
                    <li key={r.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
                      <span className="font-medium text-slate-700">
                        {minutesToHHMM(r.startMinute)} – {r.endMinute >= 1440 ? "24:00" : minutesToHHMM(r.endMinute)}
                        <span className="ml-1.5 text-xs font-normal text-slate-400">{turns(r.startMinute, r.endMinute)} turno{turns(r.startMinute, r.endMinute) === 1 ? "" : "s"}</span>
                      </span>
                      <ActionForm action={deleteAvailabilityAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <SubmitButton className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" pendingText="…">
                          <X className="h-4 w-4" aria-hidden /><span className="sr-only">Eliminar rango</span>
                        </SubmitButton>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
                <ActionForm action={addAvailabilityAction} className="mt-auto">
                  <input type="hidden" name="weekday" value={wd} />
                  <div className="flex items-center gap-1.5">
                    <input type="time" name="start" step={900} required defaultValue="08:00" className="input px-2 py-1.5 text-xs" aria-label={`Desde (${WEEKDAYS[wd]})`} />
                    <span className="text-xs text-slate-400">a</span>
                    <input type="time" name="end" step={900} required defaultValue="12:00" className="input px-2 py-1.5 text-xs" aria-label={`Hasta (${WEEKDAYS[wd]})`} />
                    <SubmitButton className="btn btn-primary btn-sm px-2" pendingText="…">
                      <Plus className="h-4 w-4" aria-hidden /><span className="sr-only">Agregar rango</span>
                    </SubmitButton>
                  </div>
                </ActionForm>
              </div>
            );
          })}
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Los rangos de un mismo día no pueden superponerse. Quitar un rango no afecta las clases ya reservadas.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Bloqueos */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-navy-900"><CalendarOff className="h-5 w-5 text-brand-600" /> Bloqueos y excepciones</h2>
          <p className="mb-4 text-sm text-slate-500">Vacaciones, feriados o compromisos: en esos períodos no se ofrecerán horarios.</p>
          <ActionForm action={addExceptionAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ex-date">Desde el día</label>
              <input id="ex-date" type="date" name="date" min={today} defaultValue={tomorrow} required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="ex-dateTo">Hasta el día (opcional)</label>
              <input id="ex-dateTo" type="date" name="dateTo" min={today} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="ex-start">Hora desde</label>
              <input id="ex-start" type="time" name="start" step={900} defaultValue="08:00" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="ex-end">Hora hasta</label>
              <input id="ex-end" type="time" name="end" step={900} defaultValue="12:00" className="input" />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
              <input type="checkbox" name="fullDay" className="h-4 w-4 accent-brand-600" /> Todo el día (ignora las horas)
            </label>
            <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">Si elegís varios días con horario, se bloquea esa franja en cada día (por ejemplo, de lunes a viernes de 08:00 a 12:00).</p>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="ex-reason">Motivo (opcional, privado)</label>
              <input id="ex-reason" name="reason" maxLength={200} className="input" placeholder="Ej.: Vacaciones de invierno" />
            </div>
            <div className="sm:col-span-2">
              <SubmitButton pendingText="Guardando…">Bloquear período</SubmitButton>
            </div>
          </ActionForm>

          <div className="mt-5 space-y-2">
            {exceptions.length === 0 ? (
              <p className="text-sm text-slate-400">No tenés bloqueos próximos.</p>
            ) : (
              exceptions.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700">{fmtDateTime(ex.startAt)} → {fmtDateTime(ex.endAt)}</p>
                    {ex.reason && <p className="truncate text-xs text-slate-500">{ex.reason}</p>}
                  </div>
                  <ActionForm action={deleteExceptionAction}>
                    <input type="hidden" name="id" value={ex.id} />
                    <SubmitButton className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" pendingText="…">
                      <Trash2 className="h-4 w-4" aria-hidden /><span className="sr-only">Eliminar bloqueo</span>
                    </SubmitButton>
                  </ActionForm>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Programar clase grupal */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-navy-900"><CalendarPlus className="h-5 w-5 text-brand-600" /> Programar clase grupal</h2>
          <p className="mb-4 text-sm text-slate-500">
            Publicá un horario grupal (por ejemplo, una vez por semana) y en el resto de tu agenda seguí dando clases individuales. Todos los inscriptos entran con el
            mismo enlace al aula. Dura {CLASS_MINUTES} minutos y la inscripción cierra 2 horas antes.
          </p>
          {!approved ? (
            <p className="text-sm text-slate-500">Disponible cuando tu perfil esté aprobado.</p>
          ) : groupServices.length === 0 ? (
            <EmptyState
              title="No tenés servicios grupales activos"
              text="Creá un servicio con modalidad grupal para poder programar clases."
              action={<Link href="/panel/profesor/servicios" className="btn btn-outline btn-sm">Ir a servicios</Link>}
            />
          ) : (
            <ActionForm action={scheduleGroupClassAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="g-service">Servicio grupal</label>
                <select id="g-service" name="serviceId" required className="input" defaultValue={groupServices[0]?.id}>
                  {groupServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} · {gs(s.price)} por alumno · {s.minSeats}–{s.maxSeats} alumnos
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="g-date">Fecha</label>
                <input id="g-date" type="date" name="date" min={today} defaultValue={tomorrow} required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="g-time">Hora de inicio</label>
                <input id="g-time" type="time" name="time" step={900} defaultValue="19:00" required className="input" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="g-weeks">Repetir</label>
                <select id="g-weeks" name="weeks" className="input" defaultValue="1">
                  <option value="1">Solo esta fecha</option>
                  <option value="2">Cada semana, 2 semanas</option>
                  <option value="4">Cada semana, 4 semanas (1 mes)</option>
                  <option value="8">Cada semana, 8 semanas (2 meses)</option>
                  <option value="12">Cada semana, 12 semanas (3 meses)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <SubmitButton pendingText="Programando…"><CalendarPlus className="h-4 w-4" /> Programar clase</SubmitButton>
              </div>
            </ActionForm>
          )}

          <h3 className="mt-6 mb-2 text-sm font-semibold text-slate-600">Próximas clases grupales</h3>
          {groupClasses.length === 0 ? (
            <p className="text-sm text-slate-400">No tenés clases grupales programadas.</p>
          ) : (
            <ul className="space-y-2">
              {groupClasses.map((b) => {
                const closed = b.enrollmentClosesAt ? b.enrollmentClosesAt <= now : false;
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-navy-900">{b.title}</p>
                      <p className="text-xs text-slate-500">{fmtDate(b.startAt)} · {fmtTime(b.startAt)}–{fmtTime(b.endAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={b._count.attendees >= b.minSeats ? "green" : "amber"}>
                        <Users className="h-3 w-3" /> {b._count.attendees}/{b.maxSeats}
                      </Badge>
                      {closed ? <Badge tone="gray">Inscripción cerrada</Badge> : <Badge tone="blue">Inscripción abierta</Badge>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
