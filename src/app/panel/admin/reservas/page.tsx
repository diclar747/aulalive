import Link from "next/link";
import type { ReactNode } from "react";
import type { BookingStatus, Prisma } from "@prisma/client";
import { MonitorPlay, Search, Users, User, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { BOOKING_STATUS_LABEL } from "@/lib/bookings";
import { fmtDate, fmtTime, gs } from "@/lib/format";
import { adminCancelBookingAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, Badge, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Reservas · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const STATUSES = Object.keys(BOOKING_STATUS_LABEL) as BookingStatus[];
const CANCELLABLE: BookingStatus[] = ["PENDING_PAYMENT", "CONFIRMED"];
const OBSERVABLE: BookingStatus[] = ["CONFIRMED", "IN_PROGRESS"];

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active ? "bg-brand-gradient text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"}`}
    >
      {children}
    </Link>
  );
}

export default async function BookingsAdminPage({ searchParams }: { searchParams: SP }) {
  const me = await requireUser(ADMIN_ROLES);
  const canCancel = can.manageFinance(me.role);
  const sp = await searchParams;
  const estadoRaw = typeof sp.estado === "string" ? sp.estado : "";
  const estado = (STATUSES as string[]).includes(estadoRaw) ? (estadoRaw as BookingStatus) : null;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";

  const where: Prisma.BookingWhereInput = {
    ...(estado ? { status: estado } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { teacher: { user: { name: { contains: q, mode: "insensitive" } } } },
            { attendees: { some: { student: { name: { contains: q, mode: "insensitive" } } } } },
          ],
        }
      : {}),
  };

  const [bookings, total, counts] = await Promise.all([
    db.booking.findMany({
      where,
      orderBy: { startAt: "desc" },
      take: 150,
      include: {
        teacher: { select: { user: { select: { name: true, avatarUrl: true } } } },
        attendees: { select: { id: true, status: true, student: { select: { name: true, avatarUrl: true } } } },
        service: { select: { subject: { select: { name: true } } } },
      },
    }),
    db.booking.count({ where }),
    db.booking.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: BookingStatus) => counts.find((c) => c.status === s)?._count ?? 0;
  const href = (s: BookingStatus | null) => {
    const p = new URLSearchParams();
    if (s) p.set("estado", s);
    if (q) p.set("q", q);
    const str = p.toString();
    return `/panel/admin/reservas${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Reservas" subtitle="Todas las clases de la plataforma · horario de Asunción" />

      <div className="card mb-5 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          {estado && <input type="hidden" name="estado" value={estado} />}
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="q">Buscar</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input id="q" name="q" defaultValue={q} placeholder="Clase, profesor o alumno" className="input pl-9" />
            </div>
          </div>
          <button className="btn btn-primary">Buscar</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          <Chip href={href(null)} active={!estado}>Todas</Chip>
          {STATUSES.map((s) => (
            <Chip key={s} href={href(s)} active={estado === s}>{BOOKING_STATUS_LABEL[s]} ({count(s)})</Chip>
          ))}
        </div>
      </div>

      {bookings.length === 0 ? (
        <EmptyState title="No hay reservas con este filtro" />
      ) : (
        <section className="card">
          <p className="px-5 pt-4 text-xs text-slate-500">{total > bookings.length ? `Mostrando las ${bookings.length} más recientes de ${total}` : `${total} reserva${total === 1 ? "" : "s"}`}</p>
          <div className="overflow-x-auto">
            <table className="table min-w-[1000px]">
              <thead>
                <tr>
                  <th>Clase</th>
                  <th>Profesor</th>
                  <th>Alumnos</th>
                  <th>Inicio</th>
                  <th>Modalidad</th>
                  <th className="text-right">Precio</th>
                  <th>Estado</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => {
                  const active = b.attendees.filter((a) => a.status === "PAID" || a.status === "PENDING_PAYMENT");
                  const shown = active.length ? active : b.attendees;
                  return (
                    <tr key={b.id}>
                      <td>
                        <p className="font-semibold text-navy-900">{b.title}</p>
                        <p className="text-xs text-slate-500">{b.service.subject.name} · <span className="font-mono">{b.id.slice(0, 8)}</span></p>
                        {b.cancelReason && <p className="text-xs text-rose-600">{b.cancelReason}</p>}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Avatar name={b.teacher.user.name} src={b.teacher.user.avatarUrl} size={28} />
                          <span className="whitespace-nowrap">{b.teacher.user.name}</span>
                        </div>
                      </td>
                      <td className="max-w-[220px]">
                        {shown.length === 0 ? (
                          <span className="text-xs text-slate-400">Sin inscriptos</span>
                        ) : (
                          <p className="text-sm text-slate-700">
                            {shown.slice(0, 3).map((a) => a.student.name).join(", ")}
                            {shown.length > 3 && <span className="text-slate-400"> +{shown.length - 3}</span>}
                          </p>
                        )}
                        {b.modality === "GROUP" && (
                          <p className="text-xs text-slate-500">{b.attendees.filter((a) => a.status === "PAID").length}/{b.maxSeats} cupos pagados</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="font-medium text-navy-900">{fmtDate(b.startAt)}</p>
                        <p className="text-xs text-slate-500">{fmtTime(b.startAt)} – {fmtTime(b.endAt)}</p>
                      </td>
                      <td>
                        {b.modality === "GROUP" ? (
                          <Badge tone="blue"><Users className="h-3 w-3" />Grupal</Badge>
                        ) : (
                          <Badge tone="violet"><User className="h-3 w-3" />Individual</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right font-semibold text-navy-900">
                        {gs(b.price)}
                        {b.modality === "GROUP" && <span className="block text-xs font-normal text-slate-500">por alumno</span>}
                      </td>
                      <td><StatusBadge status={b.status} /></td>
                      <td>
                        <div className="flex flex-col items-end gap-2">
                          {OBSERVABLE.includes(b.status) && (
                            <Link href={`/aula/${b.id}`} className="btn btn-outline btn-sm"><MonitorPlay className="h-4 w-4" />Observar aula</Link>
                          )}
                          {canCancel && CANCELLABLE.includes(b.status) && (
                            <details className="text-left">
                              <summary className="btn btn-danger btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                <XCircle className="h-4 w-4" />Cancelar y reembolsar
                              </summary>
                              <div className="mt-2 w-72 rounded-2xl border border-slate-100 bg-white p-3 shadow-lg">
                                <ActionForm action={adminCancelBookingAction}>
                                  <input type="hidden" name="bookingId" value={b.id} />
                                  <label className="label">Motivo (se informa al alumno y al profesor)</label>
                                  <textarea name="reason" required minLength={5} rows={3} className="input" placeholder="Ej.: el profesor reportó un problema de salud" />
                                  <p className="mt-2 text-xs text-slate-500">Si hay pagos acreditados, se registra el reembolso completo en el libro contable.</p>
                                  <div className="mt-2 flex justify-end">
                                    <SubmitButton className="btn btn-danger btn-sm">Confirmar cancelación</SubmitButton>
                                  </div>
                                </ActionForm>
                              </div>
                            </details>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {!canCancel && (
        <p className="mt-4 text-xs text-slate-500">Las cancelaciones con reembolso solo pueden realizarlas Super Admin o Finanzas.</p>
      )}
    </>
  );
}
