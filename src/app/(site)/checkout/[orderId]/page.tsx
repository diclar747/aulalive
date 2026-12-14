import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { expireStaleHolds } from "@/lib/bookings";
import { sandboxEnabled } from "@/lib/payments";
import { fmtDateTime, gs } from "@/lib/format";
import { Avatar } from "@/components/ui";
import { CheckoutClient } from "@/components/checkout-client";

export const metadata: Metadata = { title: "Pago", robots: { index: false, follow: false } };

export default async function CheckoutPage(props: PageProps<"/checkout/[orderId]">) {
  const user = await requireUser(["STUDENT"]);
  const { orderId } = await props.params;
  await expireStaleHolds();
  const order = await db.paymentOrder.findUnique({
    where: { id: orderId },
    include: { booking: { include: { teacher: { include: { user: true } }, service: { include: { subject: true } }, attendees: { where: { studentId: user.id } } } } },
  });
  if (!order || order.studentId !== user.id) notFound();
  const b = order.booking;
  const hold = b.modality === "GROUP" ? b.attendees[0]?.holdExpiresAt : b.holdExpiresAt;

  return (
    <div className="bg-surface">
      <div className="mx-auto grid grid-cols-1 max-w-5xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[1fr_380px]">
        <div className="card p-6">
          <h1 className="text-2xl font-bold text-navy-900">
            {order.status === "PAID" ? "¡Pago confirmado!" : order.status === "CREATED" ? "Confirmá tu pago" : "Pago no completado"}
          </h1>
          {order.status === "PAID" && (
            <div className="mt-6 text-center">
              <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
              <p className="mt-3 text-lg font-semibold text-navy-900">Tu reserva está confirmada</p>
              <p className="mt-1 text-sm text-slate-500">El pago fue validado por el servidor (webhook firmado). Te enviamos una notificación con los detalles.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/panel/alumno/clases" className="btn btn-primary">Ver mis clases</Link>
                <Link href={`/aula/${b.id}`} className="btn btn-outline">Ir al aula</Link>
              </div>
            </div>
          )}
          {order.status === "CREATED" && (
            <div className="mt-5">
              <CheckoutClient orderId={order.id} providerRef={order.providerRef} status={order.status} holdExpiresAt={hold?.toISOString() ?? null} sandbox={sandboxEnabled()} />
            </div>
          )}
          {["EXPIRED", "FAILED", "REFUNDED"].includes(order.status) && (
            <div className="mt-6 text-center">
              <XCircle className="mx-auto h-16 w-16 text-rose-500" />
              <p className="mt-3 font-semibold text-navy-900">
                {order.status === "EXPIRED" ? "La reserva del horario venció" : order.status === "FAILED" ? "El pago fue rechazado" : "El pago fue reembolsado"}
              </p>
              <p className="mt-1 text-sm text-slate-500">Podés volver a elegir un horario disponible.</p>
              <Link href={`/profesor/${b.teacher.slug}`} className="btn btn-primary mt-5">Elegir otro horario</Link>
            </div>
          )}
        </div>

        <aside className="card h-fit p-6">
          <p className="text-sm font-semibold text-slate-500">Resumen</p>
          <div className="mt-4 flex items-center gap-3">
            <Avatar name={b.teacher.user.name} src={b.teacher.user.avatarUrl} size={48} />
            <div>
              <p className="font-bold text-navy-900">{b.title}</p>
              <p className="text-xs text-slate-500">con {b.teacher.user.name}</p>
            </div>
          </div>
          <div className="mt-5 space-y-2 text-sm">
            <p className="flex items-center gap-2 text-slate-600"><CalendarDays className="h-4 w-4 text-brand-600" /> {fmtDateTime(b.startAt)}</p>
            <p className="flex items-center gap-2 text-slate-600"><Clock className="h-4 w-4 text-brand-600" /> {Math.round((b.endAt.getTime() - b.startAt.getTime()) / 60000)} min · {b.modality === "GROUP" ? "Clase grupal" : "Clase individual"}</p>
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Precio {b.modality === "GROUP" ? "por alumno" : "por clase"}</span><span>{gs(order.amount)}</span></div>
            <div className="mt-2 flex justify-between text-base font-bold text-navy-900"><span>Total</span><span>{gs(order.amount)}</span></div>
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" /> {b.modality === "GROUP" ? "Pago por adelantado. Para cancelar un cupo grupal, escribinos a soporte." : "Pago por adelantado. Cancelación gratuita hasta 24 h antes de la clase."} Ref.: {order.providerRef.slice(0, 15)}…</p>
          <p className="mt-2 text-xs text-slate-500">
            Al pagar aceptás las <Link href="/politicas" className="font-semibold text-brand-700 hover:underline">políticas del servicio</Link>: sé puntual, la clase dura lo programado.
          </p>
        </aside>
      </div>
    </div>
  );
}
