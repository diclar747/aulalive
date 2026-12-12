import Link from "next/link";
import { Video } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, fmtTime, gs } from "@/lib/format";
import { Avatar, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/form";
import { leaveReview, studentCancel } from "@/app/actions/booking";

export default async function StudentClasses(props: PageProps<"/panel/alumno/clases">) {
  const user = await requireUser(["STUDENT"]);
  const tab = (await props.searchParams).tab === "pasadas" ? "pasadas" : "proximas";
  const now = new Date();
  const earlyMs = (await getSettings()).classroomEarlyMinutes * 60000;
  const bookings = await db.booking.findMany({
    where: {
      attendees: { some: { studentId: user.id, status: { in: ["PAID", "REFUNDED"] } } },
      ...(tab === "proximas" ? { status: { in: ["CONFIRMED", "IN_PROGRESS"] }, endAt: { gt: now } } : { OR: [{ status: { in: ["COMPLETED", "CANCELLED", "REFUNDED", "NO_SHOW"] } }, { endAt: { lte: now } }] }),
    },
    include: { teacher: { include: { user: true } }, reviews: { where: { studentId: user.id } }, attendees: { where: { studentId: user.id }, select: { status: true } } },
    orderBy: { startAt: tab === "proximas" ? "asc" : "desc" },
    take: 50,
  });

  return (
    <div>
      <PageHeader title="Mis clases" subtitle="Tus reservas, acceso al aula e historial" actions={<Link href="/profesores" className="btn btn-primary">Reservar nueva clase</Link>} />
      <div className="mb-5 inline-flex rounded-xl bg-white p-1 shadow-sm">
        {[["proximas", "Próximas"], ["pasadas", "Historial"]].map(([k, l]) => (
          <Link key={k} href={`?tab=${k}`} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === k ? "bg-brand-gradient text-white" : "text-slate-600"}`}>{l}</Link>
        ))}
      </div>
      <div className="space-y-3">
        {bookings.length === 0 && <EmptyState title={tab === "proximas" ? "No tenés clases próximas" : "Todavía no hay historial"} />}
        {bookings.map((b) => {
          const paid = b.attendees.some((a) => a.status === "PAID");
          const canEnter = paid && ["CONFIRMED", "IN_PROGRESS"].includes(b.status) && b.startAt.getTime() - earlyMs <= now.getTime();
          return (
            <div key={b.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-4">
                <Avatar name={b.teacher.user.name} src={b.teacher.user.avatarUrl} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900">{b.title} {b.modality === "GROUP" && <span className="badge ml-1 bg-blue-100 text-blue-700">Grupal</span>}</p>
                  <p className="text-xs text-slate-500">Prof. {b.teacher.user.name} · {fmtDateTime(b.startAt)} – {fmtTime(b.endAt)} · {gs(b.price)}</p>
                </div>
                <StatusBadge status={b.status} />
                {canEnter && <Link href={`/aula/${b.id}`} className="btn btn-success btn-sm"><Video className="h-4 w-4" /> Entrar al aula</Link>}
                {b.status === "CONFIRMED" && b.modality === "INDIVIDUAL" && !canEnter && (
                  <ActionForm action={studentCancel}>
                    <input type="hidden" name="bookingId" value={b.id} />
                    <SubmitButton className="btn btn-ghost btn-sm text-rose-600">Cancelar</SubmitButton>
                  </ActionForm>
                )}
              </div>
              {b.status === "COMPLETED" && b.reviews.length === 0 && (
                <ActionForm action={leaveReview} className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <div>
                    <label className="label">Calificación</label>
                    <select name="rating" className="input w-28" defaultValue="5">
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
                    </select>
                  </div>
                  <div className="min-w-60 flex-1">
                    <label className="label">Tu reseña</label>
                    <input name="comment" className="input" placeholder="¿Cómo fue la clase?" maxLength={500} />
                  </div>
                  <SubmitButton className="btn btn-primary btn-sm">Enviar reseña</SubmitButton>
                </ActionForm>
              )}
              {b.reviews[0] && <p className="mt-3 text-xs text-slate-500">Tu reseña: {"★".repeat(b.reviews[0].rating)} “{b.reviews[0].comment}”</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
