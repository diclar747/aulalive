/**
 * Reglas comerciales de AulaLive (se usan en el servidor y en la interfaz).
 *
 * - Cada clase dura 50 minutos; el profesor tiene 10 minutos de receso antes de la siguiente.
 * - El profesor fija el precio de su clase individual: mínimo Gs. 30.000, en múltiplos de Gs. 1.000.
 * - En las clases grupales cada alumno paga el 50% del precio individual del profesor.
 * - AulaLive retiene el 20% de cada clase; el 80% es para el profesor (configurable en Ajustes).
 */
export const CLASS_MINUTES = 50;
export const BREAK_MINUTES = 10;
/** Un turno completo: clase + receso. Los horarios individuales se ofrecen cada 60 minutos. */
export const SLOT_MINUTES = CLASS_MINUTES + BREAK_MINUTES;

export const MIN_CLASS_PRICE = 30_000;
export const MAX_CLASS_PRICE = 10_000_000;
export const PRICE_STEP = 1_000;
export const GROUP_DISCOUNT_PCT = 50;

/** Precio por alumno de una clase grupal a partir del precio individual del profesor. */
export function groupSeatPrice(individualPrice: number) {
  return Math.round((individualPrice * (100 - GROUP_DISCOUNT_PCT)) / 100);
}

/** Precio individual de referencia a partir del precio por alumno guardado en un servicio grupal. */
export function individualFromGroup(seatPrice: number) {
  return Math.round((seatPrice * 100) / (100 - GROUP_DISCOUNT_PCT));
}

export const MIN_GROUP_SEAT_PRICE = groupSeatPrice(MIN_CLASS_PRICE);
