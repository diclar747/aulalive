import { TZ } from "./format";

/** Partes de fecha/hora en la zona America/Asuncion. */
export function zonedParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    weekday: wd,
  };
}

/** Desfase (minutos) de la zona respecto de UTC en un instante dado. */
function offsetMinutes(at: Date): number {
  const p = zonedParts(at);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** Convierte una fecha local de Asunción (año, mes, día, minutos desde 00:00) a un instante UTC. */
export function zonedToUtc(year: number, month: number, day: number, minutes: number): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, 0, minutes));
  const off = offsetMinutes(guess);
  const result = new Date(guess.getTime() - off * 60000);
  const off2 = offsetMinutes(result);
  return off2 === off ? result : new Date(guess.getTime() - off2 * 60000);
}

/** Inicio del día local (Asunción) que contiene `d`, desplazado `addDays`. */
export function localDay(d: Date, addDays = 0) {
  const p = zonedParts(d);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day + addDays));
  return { year: base.getUTCFullYear(), month: base.getUTCMonth() + 1, day: base.getUTCDate(), weekday: base.getUTCDay() };
}
