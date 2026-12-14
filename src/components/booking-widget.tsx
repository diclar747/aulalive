"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock, ShieldCheck, UserRound } from "lucide-react";
import { ActionForm, SubmitButton } from "./form";
import { reserveIndividual } from "@/app/actions/booking";

type Service = { id: string; title: string; durationMin: number; price: number; level: string; slots: string[] };

const TZ = "America/Asuncion";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  return {
    wd: new Intl.DateTimeFormat("es-PY", { timeZone: TZ, weekday: "short" }).format(d).replace(".", ""),
    day: new Intl.DateTimeFormat("es-PY", { timeZone: TZ, day: "numeric" }).format(d),
    month: new Intl.DateTimeFormat("es-PY", { timeZone: TZ, month: "short" }).format(d).replace(".", ""),
  };
};
const time = (iso: string) => new Intl.DateTimeFormat("es-PY", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const gs = (n: number) => "Gs. " + n.toLocaleString("es-PY").replace(/,/g, ".");

export function BookingWidget({ services, back }: { services: Service[]; back: string }) {
  const [serviceId, setServiceId] = useState(services[0]?.id);
  const service = services.find((s) => s.id === serviceId);
  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of service?.slots ?? []) {
      const k = dayKey(s);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [service]);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const activeDay = day && days.some(([k]) => k === day) ? day : days[0]?.[0];
  const daySlots = days.find(([k]) => k === activeDay)?.[1] ?? [];

  if (!services.length) return <p className="text-sm text-slate-500">Este profesor aún no publicó clases individuales.</p>;

  return (
    <ActionForm action={reserveIndividual}>
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="startAt" value={slot ?? ""} />
      <p className="label">1. Elegí la clase</p>
      <div className="space-y-2">
        {services.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => { setServiceId(s.id); setSlot(null); setDay(null); }}
            className={`w-full rounded-xl border-2 p-3 text-left transition ${s.id === serviceId ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-brand-300"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-navy-900">{s.title}</p>
              <p className="text-sm font-bold text-brand-700">{gs(s.price)}</p>
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3 w-3" /> {s.durationMin} min · {s.level} · por clase</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-violet-700"><UserRound className="h-3 w-3" /> Individual: atención 100% para vos</p>
          </button>
        ))}
      </div>

      <p className="label mt-5 flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" /> 2. Elegí día y horario <span className="font-normal text-slate-400">(hora de Asunción)</span></p>
      {days.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No hay horarios libres en los próximos 14 días.</p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {days.map(([k, slots]) => {
              const l = dayLabel(slots[0]);
              const active = k === activeDay;
              return (
                <button type="button" key={k} onClick={() => { setDay(k); setSlot(null); }}
                  className={`flex min-w-14 flex-col items-center rounded-xl border-2 px-2 py-2 text-xs transition ${active ? "border-brand-500 bg-brand-gradient text-white" : "border-slate-200 text-slate-600 hover:border-brand-300"}`}>
                  <span className="capitalize">{l.wd}</span>
                  <span className="text-lg font-bold leading-tight">{l.day}</span>
                  <span className="capitalize">{l.month}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {daySlots.map((s) => (
              <button type="button" key={s} onClick={() => setSlot(s)}
                className={`rounded-lg border-2 py-1.5 text-xs font-semibold transition ${slot === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-navy-900 hover:border-brand-400"}`}>
                {time(s)}
              </button>
            ))}
          </div>
        </>
      )}

      {service && slot && (
        <div className="mt-5 rounded-xl bg-slate-50 p-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Clase</span><b className="text-right">{service.title}</b></div>
          <div className="mt-1 flex justify-between"><span className="text-slate-500">Fecha</span><b className="capitalize">{dayLabel(slot).wd} {dayLabel(slot).day} {dayLabel(slot).month} · {time(slot)}</b></div>
          <div className="mt-1 flex justify-between"><span className="text-slate-500">Duración</span><b>{service.durationMin} minutos</b></div>
          <div className="mt-1 flex justify-between"><span className="text-slate-500">Total</span><b className="text-brand-700">{gs(service.price)}</b></div>
        </div>
      )}
      <div className="mt-4">
        {slot ? (
          <SubmitButton className="btn btn-primary w-full py-3" pendingText="Reservando horario…">Reservar y pagar</SubmitButton>
        ) : (
          <button type="button" disabled className="btn btn-primary w-full py-3">Elegí un horario</button>
        )}
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Pago por adelantado con QR o tarjeta. El horario se reserva por 10 minutos.</p>
      <p className="mt-1 text-center text-xs text-slate-400">
        Al reservar aceptás las <Link href="/politicas" className="font-semibold text-brand-700 hover:underline">políticas del servicio</Link>.
      </p>
    </ActionForm>
  );
}
