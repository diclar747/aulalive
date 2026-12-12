import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Users, Video, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtDateTime, fmtTime, fmtWeekday, gs } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, Badge, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { cancelClassAction, completeClassAction } from "@/app/actions/teacher";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TeacherClassesPage(props: Props) {
  const sp = await props.searchParams;
  const tab = sp.tab === "pasadas" ? "pasadas" : "proximas";
  const user = await requireUser(["TEACHER"]);
  const teacher = await db.teacherProfile.findUnique({ where: { userId: user.id } });
  if (!teacher) return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte." />;

  const settings = await getSettings();
  const now = new Date();
  const [upcomingCount, pastCount] = await Promise.all([
    db.booking.count({ where: { teacherId: teacher.id, status: { in: ["CONFIRMED", "IN_PROGRESS"] } } }),
    db.booking.count({ where: { teacherId: teacher.id, status: { in: ["COMPLETED", "CANCELLED", "REFUNDED", "NO_SHOW", "DISPUTED"] } } }),
  ]);

  return (
    <div>
      <PageHeader title="Mis clases" subtitle="Gestioná tus clases, entrá al aula y finalizá las sesiones dictadas" />
      <div className="mb-6 inline-flex rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-100">
        <TabLink href="/panel/profesor/clases?tab=proximas" active={tab === "proximas"} label="Próximas" count={upcomingCount} />
        <TabLink href="/panel/profesor/clases?tab=pasadas" active={tab === "pasadas"} label="Pasadas" count={pastCount} />
      </div>
      {tab === "proximas" ? (
        <Upcoming teacherId={teacher.id} now={now} earlyMinutes={settings.classroomEarlyMinutes} />
      ) : (
        <Past teacherId={teacher.id} teacherPct={100 - settings.commissionPct} />
      )}
    </div>
  );
}

function TabLink({ href, active, label, count }: { href: string; active: boolean; label: string; count: number }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${active ? "bg-brand-gradient text-white shadow" : "text-slate-600 hover:bg-slate-50"}`}
    >
      {label}
      <span className={`rounded-full px-2 text-xs ${active ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{count}</span>
    </Link>
  );
}

async function Upcoming({ teacherId, now, earlyMinutes }: { teacherId: string; now: Date; earlyMinutes: number }) {
  const bookings = await db.booking.findMany({
    where: { teacherId, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
    orderBy: { startAt: "asc" },
    take: 50,
    include: {
      service: { include: { subject: true } },
      attendees: { where: { status: "PAID" }, include: { student: { select: { id: true, name: true, avatarUrl: true, email: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (bookings.length === 0) {
    return (
      <EmptyState
        title="No tenés clases próximas"
        text="Cuando un alumno reserve o programes una clase grupal, aparecerá acá."
        action={<Link href="/panel/profesor/agenda" className="btn btn-outline btn-sm">Revisar mi agenda</Link>}
      />
    );
  }
  return (
    <div className="space-y-4">
      {bookings.map((b) => {
        const started = b.startAt <= now;
        const ended = b.endAt <= now;
        const canEnter = b.startAt.getTime() - earlyMinutes * 60000 <= now.getTime();
        const group = b.modality === "GROUP";
        return (
          <article key={b.id} className="card p-5">
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-50 text-center">
                <span className="text-[11px] font-semibold text-brand-600">{fmtDate(b.startAt, { year: undefined })}</span>
                <span className="text-lg font-bold text-navy-900">{fmtTime(b.startAt)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-navy-900">{b.title}</h3>
                  <StatusBadge status={b.status} />
                  {group ? <Badge tone="blue"><Users className="h-3 w-3" /> Grupal {b.attendees.length}/{b.maxSeats}</Badge> : <Badge tone="violet">Individual</Badge>}
                  {started && !ended && <Badge tone="red"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-rose-500" /> En horario</Badge>}
                  {ended && <Badge tone="amber">Pendiente de finalizar</Badge>}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                  <span>{fmtWeekday(b.startAt)}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {fmtTime(b.startAt)}–{fmtTime(b.endAt)}</span>
                  <span>{b.service.subject.name}</span>
                  <span>{gs(b.price)}{group ? " por alumno" : ""}</span>
                </p>
                {group && b.attendees.length < b.minSeats && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> Cupo mínimo: {b.minSeats} alumnos (inscriptos: {b.attendees.length})
                  </p>
                )}
              </div>
              <Link href={`/aula/${b.id}`} className={`btn btn-sm ${canEnter ? "btn-primary" : "btn-outline"}`}>
                <Video className="h-4 w-4" /> Entrar al aula
              </Link>
            </div>

            <div className="mt-4 rounded-2xl bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Alumnos ({b.attendees.length})</p>
              {b.attendees.length === 0 ? (
                <p className="text-sm text-slate-400">Todavía no hay alumnos con pago confirmado.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {b.attendees.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-sm shadow-sm">
                      <Avatar name={a.student.name} src={a.student.avatarUrl} size={26} />
                      <span className="text-slate-700">{a.student.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {started ? (
                <details className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-3" open={ended}>
                  <summary className="cursor-pointer text-sm font-semibold text-emerald-800">
                    <CheckCircle2 className="mr-1 inline h-4 w-4" /> Finalizar clase
                  </summary>
                  <ActionForm action={completeClassAction} className="mt-3 space-y-3">
                    <input type="hidden" name="bookingId" value={b.id} />
                    {b.attendees.length > 0 && (
                      <fieldset>
                        <legend className="label">Marcá quiénes asistieron</legend>
                        <div className="space-y-1">
                          {b.attendees.map((a) => (
                            <label key={a.id} className="flex items-center gap-2 text-sm text-slate-700">
                              <input type="checkbox" name="attended" value={a.student.id} defaultChecked className="h-4 w-4 accent-emerald-600" />
                              {a.student.name}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                    <p className="text-xs text-slate-500">Al finalizar, tu parte queda como saldo pendiente durante el período de seguridad y luego pasa a disponible.</p>
                    <SubmitButton className="btn btn-success btn-sm" pendingText="Finalizando…">Confirmar finalización</SubmitButton>
                  </ActionForm>
                </details>
              ) : (
                <div className="rounded-2xl border border-slate-100 p-3 text-sm text-slate-500">
                  <CheckCircle2 className="mr-1 inline h-4 w-4" /> Podrás finalizar la clase desde su hora de inicio ({fmtDateTime(b.startAt)}).
                </div>
              )}
              {b.status === "CONFIRMED" && (
                <details className="rounded-2xl border border-rose-100 bg-rose-50/40 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-rose-700">
                    <XCircle className="mr-1 inline h-4 w-4" /> Cancelar clase
                  </summary>
                  <ActionForm action={cancelClassAction} className="mt-3 space-y-3">
                    <input type="hidden" name="bookingId" value={b.id} />
                    <div>
                      <label className="label" htmlFor={`reason-${b.id}`}>Motivo (lo verán los alumnos)</label>
                      <textarea id={`reason-${b.id}`} name="reason" rows={2} required minLength={5} maxLength={300} className="input" placeholder="Ej.: Tuve un imprevisto de salud" />
                    </div>
                    <p className="text-xs text-slate-500">
                      {b.attendees.length > 0 ? "Se reembolsará el 100% a los alumnos que pagaron. Esta acción no se puede deshacer." : "Esta acción no se puede deshacer."}
                    </p>
                    <SubmitButton className="btn btn-danger btn-sm" pendingText="Cancelando…">Cancelar y reembolsar</SubmitButton>
                  </ActionForm>
                </details>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

async function Past({ teacherId, teacherPct }: { teacherId: string; teacherPct: number }) {
  const bookings = await db.booking.findMany({
    where: { teacherId, status: { in: ["COMPLETED", "CANCELLED", "REFUNDED", "NO_SHOW", "DISPUTED"] } },
    orderBy: { startAt: "desc" },
    take: 100,
    include: {
      attendees: { where: { status: { in: ["PAID", "REFUNDED"] } }, include: { student: { select: { name: true, avatarUrl: true } } } },
      reviews: { select: { rating: true } },
    },
  });
  if (bookings.length === 0) return <EmptyState title="Todavía no tenés clases pasadas" />;

  const earnings = await db.ledgerEntry.groupBy({
    by: ["bookingId"],
    where: { teacherId, account: "TEACHER_PENDING", journalType: "CLASS_SETTLEMENT", bookingId: { in: bookings.map((b) => b.id) } },
    _sum: { amount: true },
  });
  const earnedBy = new Map(earnings.map((e) => [e.bookingId, e._sum.amount ?? 0]));
  const total = bookings.reduce((a, b) => a + (earnedBy.get(b.id) ?? 0), 0);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <p className="text-sm text-slate-500">Últimas {bookings.length} clases</p>
        <p className="text-sm">Tus ganancias ({teacherPct}%): <span className="font-bold text-navy-900">{gs(total)}</span></p>
      </div>
      <div className="overflow-x-auto">
        <table className="table min-w-[760px]">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Clase</th>
              <th>Alumnos</th>
              <th>Estado</th>
              <th className="text-right">Tu ganancia</th>
              <th>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => {
              const earned = earnedBy.get(b.id) ?? 0;
              const avg = b.reviews.length ? b.reviews.reduce((a, r) => a + r.rating, 0) / b.reviews.length : null;
              return (
                <tr key={b.id}>
                  <td className="whitespace-nowrap">
                    <p className="font-medium text-slate-700">{fmtDate(b.startAt)}</p>
                    <p className="text-xs text-slate-400">{fmtTime(b.startAt)}–{fmtTime(b.endAt)}</p>
                  </td>
                  <td>
                    <p className="font-medium text-navy-900">{b.title}</p>
                    <p className="text-xs text-slate-400">
                      {b.modality === "GROUP" ? "Grupal" : "Individual"}
                      {avg !== null && ` · ★ ${avg.toFixed(1)}`}
                    </p>
                    {b.cancelReason && <p className="text-xs text-rose-500">{b.cancelReason}</p>}
                  </td>
                  <td className="text-slate-600">
                    {b.attendees.length === 0 ? "—" : b.attendees.length === 1 ? b.attendees[0].student.name : `${b.attendees.length} alumnos`}
                  </td>
                  <td><StatusBadge status={b.status} /></td>
                  <td className="whitespace-nowrap text-right font-semibold text-navy-900">{earned > 0 ? gs(earned) : "—"}</td>
                  <td className="whitespace-nowrap text-xs">
                    {b.status !== "COMPLETED" || earned === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : b.fundsReleasedAt ? (
                      <Badge tone="green">Disponible</Badge>
                    ) : (
                      <span className="text-amber-700">Pendiente{b.releaseAt ? ` hasta ${fmtDateTime(b.releaseAt)}` : ""}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
