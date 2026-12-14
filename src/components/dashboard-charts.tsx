"use client";

import { useState } from "react";

export type MonthPoint = { key: string; label: string; long: string; earnings: number; classes: number };

const nf = new Intl.NumberFormat("es-PY");
const gsFull = (n: number) => `Gs. ${nf.format(Math.round(n)).replace(/,/g, ".")}`;

/** Gs. compacto para ejes y etiquetas: 850 mil, 1,2 M. */
function gsShort(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("es-PY", { maximumFractionDigits: 1 })} M`;
  if (n >= 1_000) return `${Math.round(n / 1_000).toLocaleString("es-PY")} mil`;
  return nf.format(n);
}

/** Escala "linda": tope redondo y 4 divisiones. */
function niceScale(max: number, integer = false) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const raw = integer ? Math.max(1, max / 4) : max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const step = integer ? Math.ceil(nice) : nice;
  const top = step * 4;
  return { top, ticks: [0, step, step * 2, step * 3, top] };
}

/**
 * Columnas de los últimos meses con dos vistas (ganancias / clases), cuadrícula sutil,
 * valor del mes actual escrito sobre la columna y tooltip al pasar el mouse o el dedo.
 */
export function EarningsChart({ data }: { data: MonthPoint[] }) {
  const [metric, setMetric] = useState<"earnings" | "classes">("earnings");
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => d[metric]);
  const { top, ticks } = niceScale(Math.max(...values), metric === "classes");
  const fmt = metric === "earnings" ? gsShort : (n: number) => nf.format(n);
  const total = values.reduce((a, b) => a + b, 0);
  const last = data.length - 1;
  const shown = hover ?? last;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {metric === "earnings" ? "Ganancias" : "Clases completadas"} · {data[shown].long}
          </p>
          <p className="mt-0.5 text-2xl font-bold tracking-tight text-navy-900">
            {metric === "earnings" ? gsFull(values[shown]) : `${nf.format(values[shown])} clase${values[shown] === 1 ? "" : "s"}`}
          </p>
          <p className="text-xs text-slate-500">
            Total {data.length} meses: <span className="font-semibold text-slate-700">{metric === "earnings" ? gsFull(total) : nf.format(total)}</span>
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold" role="tablist" aria-label="Métrica del gráfico">
          {(["earnings", "classes"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={metric === m}
              onClick={() => setMetric(m)}
              className={`rounded-lg px-3 py-1.5 transition ${metric === m ? "bg-white text-navy-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              {m === "earnings" ? "Ganancias" : "Clases"}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-9 flex h-56 gap-3" onMouseLeave={() => setHover(null)}>
        {/* Eje Y */}
        <div className="relative w-12 shrink-0 text-right text-[11px] tabular-nums text-slate-400" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(t / top) * 100}% * (200 / 224) + 24px)` }}>
              {fmt(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {/* Cuadrícula */}
          <div className="absolute inset-x-0 bottom-6 top-0" aria-hidden>
            {ticks.map((t) => (
              <div key={t} className={`absolute inset-x-0 h-px ${t === 0 ? "bg-slate-300" : "bg-slate-200/70"}`} style={{ bottom: `${(t / top) * 100}%` }} />
            ))}
          </div>
          {/* Columnas */}
          <div className="absolute inset-0 flex">
            {data.map((d, i) => {
              const v = d[metric];
              const pct = top ? (v / top) * 100 : 0;
              const active = hover === i;
              const current = i === last;
              return (
                <button
                  key={d.key}
                  type="button"
                  className="group relative flex h-full flex-1 flex-col items-center outline-none"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onClick={() => setHover(i)}
                  aria-label={`${d.long}: ${metric === "earnings" ? gsFull(v) : `${v} clase${v === 1 ? "" : "s"}`}`}
                >
                  <div className={`absolute inset-x-1 bottom-6 top-0 rounded-lg transition ${active ? "bg-brand-50" : ""}`} />
                  <div className="relative flex w-full flex-1 items-end justify-center pb-0">
                    <div className="relative flex w-full max-w-[28px] flex-col items-center" style={{ height: `${pct}%` }}>
                      {(current || active) && v > 0 && (
                        <span className="absolute -top-6 whitespace-nowrap text-[11px] font-bold tabular-nums text-navy-900">{fmt(v)}</span>
                      )}
                      <div
                        className={`h-full w-full rounded-t-[4px] transition-colors ${
                          current ? "bg-gradient-to-t from-brand-700 to-brand-500" : active ? "bg-brand-500" : "bg-brand-300"
                        } ${v > 0 ? "min-h-[3px]" : ""}`}
                      />
                    </div>
                  </div>
                  <span className={`h-6 pt-1.5 text-[11px] font-semibold capitalize ${current ? "text-navy-900" : "text-slate-500"}`}>{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tabla accesible */}
      <table className="sr-only">
        <caption>{metric === "earnings" ? "Ganancias por mes" : "Clases completadas por mes"}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}><th>{d.long}</th><td>{metric === "earnings" ? gsFull(d.earnings) : d.classes}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type BalanceSegment = { label: string; value: number; color: string; hint: string };

/** Barra apilada del saldo (disponible / pendiente / en retiro) con leyenda y montos visibles. */
export function BalanceBar({ segments }: { segments: BalanceSegment[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = segments.reduce((a, s) => a + s.value, 0);
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100" role="img" aria-label={segments.map((s) => `${s.label}: ${gsFull(s.value)}`).join(", ")}>
        {total > 0 &&
          segments.filter((s) => s.value > 0).map((s) => {
            const idx = segments.indexOf(s);
            return (
              <div
                key={s.label}
                className={`h-full transition-opacity ${hover !== null && hover !== idx ? "opacity-40" : ""}`}
                style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
                onMouseEnter={() => setHover(idx)}
                onMouseLeave={() => setHover(null)}
                title={`${s.label}: ${gsFull(s.value)}`}
              />
            );
          })}
      </div>
      <ul className="mt-4 space-y-2.5">
        {segments.map((s, i) => (
          <li
            key={s.label}
            className={`flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm transition ${hover === i ? "bg-slate-50" : ""}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-slate-700">{s.label}</span>
              <span className="block text-xs text-slate-400">{s.hint}</span>
            </span>
            <span className="font-semibold tabular-nums text-navy-900">{gsFull(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
