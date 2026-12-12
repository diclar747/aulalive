import { db } from "./db";

export const DEFAULT_SETTINGS = {
  commissionPct: "20", // comisión AulaLive
  minWithdrawal: "50000", // retiro mínimo (Gs.)
  holdMinutes: "10", // retención temporal del horario en checkout
  releaseHours: "48", // horas tras completar la clase antes de liberar el saldo
  classroomEarlyMinutes: "15", // minutos antes del inicio en que se habilita el aula
  processorFeePct: "0", // costo de la pasarela (se registra aparte)
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;

export async function getSettings(): Promise<Record<SettingKey, number>> {
  const rows = await db.setting.findMany();
  const out = {} as Record<SettingKey, number>;
  for (const k of Object.keys(DEFAULT_SETTINGS) as SettingKey[]) {
    const row = rows.find((r) => r.key === k);
    out[k] = Number(row?.value ?? DEFAULT_SETTINGS[k]);
  }
  return out;
}

export const SETTING_LABELS: Record<SettingKey, string> = {
  commissionPct: "Comisión de la plataforma (%)",
  minWithdrawal: "Retiro mínimo (Gs.)",
  holdMinutes: "Retención de horario en checkout (min)",
  releaseHours: "Liberación de saldo tras la clase (horas)",
  classroomEarlyMinutes: "Apertura del aula antes del inicio (min)",
  processorFeePct: "Costo de pasarela registrado aparte (%)",
};
