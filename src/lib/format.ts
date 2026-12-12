export const TZ = "America/Asuncion";

/** Guaraníes: siempre enteros. 150000 → "Gs. 150.000" */
export function gs(amount: number): string {
  return "Gs. " + Math.round(amount).toLocaleString("es-PY", { maximumFractionDigits: 0 }).replace(/,/g, ".");
}

export function fmtDate(d: Date | string, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat("es-PY", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", ...opts }).format(new Date(d));
}

export function fmtTime(d: Date | string): string {
  return new Intl.DateTimeFormat("es-PY", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d));
}

export function fmtDateTime(d: Date | string): string {
  return `${fmtDate(d)} · ${fmtTime(d)}`;
}

export function fmtWeekday(d: Date | string): string {
  const s = new Intl.DateTimeFormat("es-PY", { timeZone: TZ, weekday: "long", day: "numeric", month: "short" }).format(new Date(d));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function minutesToHHMM(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
