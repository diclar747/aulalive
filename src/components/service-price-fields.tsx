"use client";

import { useEffect, useRef, useState } from "react";
import { Clock, TrendingUp, Users, UserRound } from "lucide-react";
import { CLASS_MINUTES, BREAK_MINUTES, GROUP_DISCOUNT_PCT, MIN_CLASS_PRICE, PRICE_STEP, groupSeatPrice } from "@/lib/pricing";

const gs = (n: number) => "Gs. " + Math.round(n).toLocaleString("es-PY").replace(/,/g, ".");
const parse = (raw: string) => {
  const clean = raw.replace(/gs\.?/i, "").replace(/[.\s]/g, "").trim();
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

type Props = {
  idPrefix: string;
  modality: "INDIVIDUAL" | "GROUP";
  /** Precio de la clase individual (en un servicio grupal, el doble del precio por alumno). */
  individualPrice?: number;
  minSeats: number;
  maxSeats: number;
  teacherPct: number;
};

/** Modalidad, precio y cupos de un servicio, con el cálculo en vivo de lo que paga el alumno y lo que gana el profesor. */
export function ServicePriceFields({ idPrefix: p, modality: initialModality, individualPrice, minSeats, maxSeats: initialMax, teacherPct }: Props) {
  const [modality, setModality] = useState(initialModality);
  const [raw, setRaw] = useState(individualPrice ? String(individualPrice) : "");
  const [maxSeats, setMaxSeats] = useState(initialMax);
  const priceRef = useRef<HTMLInputElement>(null);

  // Campos no controlados: si el formulario se limpia tras guardar, el resumen vuelve a los valores iniciales
  useEffect(() => {
    const form = priceRef.current?.form;
    if (!form) return;
    const onReset = () => {
      setModality(initialModality);
      setRaw(individualPrice ? String(individualPrice) : "");
      setMaxSeats(initialMax);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initialModality, individualPrice, initialMax]);
  const price = parse(raw);
  const valid = Number.isFinite(price) && price >= MIN_CLASS_PRICE && price % PRICE_STEP === 0;
  const group = modality === "GROUP";
  const seat = valid ? groupSeatPrice(price) : null;
  const perStudent = group ? seat : valid ? price : null;
  const teacherShare = perStudent != null ? (perStudent * teacherPct) / 100 : null;
  const fullGroup = group && seat != null && maxSeats >= 2 ? (seat * maxSeats * teacherPct) / 100 : null;

  return (
    <>
      <div className="sm:col-span-2">
        <span className="label">Modalidad</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Modalidad">
          {(
            [
              ["INDIVIDUAL", UserRound, "Individual", "1 alumno · atención total"],
              ["GROUP", Users, "Grupal", `Varios alumnos · ${GROUP_DISCOUNT_PCT}% más barata`],
            ] as const
          ).map(([value, Icon, label, hint]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-start gap-2 rounded-xl border-2 p-3 text-sm transition ${modality === value ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white hover:border-brand-300"}`}
            >
              <input type="radio" name="modality" value={value} defaultChecked={initialModality === value} onChange={() => setModality(value)} className="sr-only" />
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${modality === value ? "text-brand-600" : "text-slate-400"}`} />
              <span>
                <span className="block font-semibold text-navy-900">{label}</span>
                <span className="block text-xs text-slate-500">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-price`}>Precio de tu clase individual (Gs.)</label>
        <input
          id={`${p}-price`}
          name="price"
          className="input"
          inputMode="numeric"
          required
          ref={priceRef}
          defaultValue={individualPrice ?? ""}
          onInput={(e) => setRaw(e.currentTarget.value)}
          placeholder="Ej.: 50.000"
          aria-describedby={`${p}-price-help`}
        />
        <p id={`${p}-price-help`} className="mt-1 text-xs text-slate-500">
          Mínimo {gs(MIN_CLASS_PRICE)}, en múltiplos de {gs(PRICE_STEP)}.{" "}
          {group ? `En la clase grupal cada alumno paga el ${100 - GROUP_DISCOUNT_PCT}% de este precio.` : "Es lo que paga el alumno por cada clase."}
        </p>
        {raw && !valid && (
          <p className="mt-1 text-xs font-medium text-rose-600">
            {Number.isFinite(price) && price < MIN_CLASS_PRICE ? `El mínimo es ${gs(MIN_CLASS_PRICE)}.` : `Usá un monto entero en múltiplos de ${gs(PRICE_STEP)}.`}
          </p>
        )}
      </div>

      {group && (
        <>
          <div>
            <label className="label" htmlFor={`${p}-min`}>Mínimo de alumnos</label>
            <input id={`${p}-min`} name="minSeats" type="number" min={1} max={50} className="input" defaultValue={minSeats} />
          </div>
          <div>
            <label className="label" htmlFor={`${p}-max`}>Máximo de alumnos</label>
            <input id={`${p}-max`} name="maxSeats" type="number" min={2} max={50} className="input" defaultValue={initialMax} onInput={(e) => setMaxSeats(Number(e.currentTarget.value) || 0)} />
          </div>
        </>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm sm:col-span-2" aria-live="polite">
        <p className="flex items-start gap-1.5 text-xs text-slate-500">
          <Clock className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            Cada clase dura <b className="text-navy-900">{CLASS_MINUTES} minutos</b> y tenés {BREAK_MINUTES} minutos de receso antes de la siguiente.
          </span>
        </p>
        <div className="mt-2 space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">{group ? "Paga cada alumno" : "Paga el alumno"}</span>
            <b className="text-navy-900">{perStudent != null ? gs(perStudent) : "—"}</b>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Recibís ({teacherPct}%){group ? " por alumno" : ""}</span>
            <b className="text-emerald-700">{teacherShare != null ? gs(teacherShare) : "—"}</b>
          </div>
          {fullGroup != null && (
            <div className="flex justify-between gap-2 border-t border-slate-100 pt-1">
              <span className="flex items-center gap-1 text-slate-500"><TrendingUp className="h-3.5 w-3.5" /> Con {maxSeats} alumnos ganás</span>
              <b className="text-emerald-700">{gs(fullGroup)}</b>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
