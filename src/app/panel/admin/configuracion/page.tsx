import { Info, Lock, Settings2 } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { DEFAULT_SETTINGS, getSettings, SETTING_LABELS, type SettingKey } from "@/lib/settings";
import { fmtDateTime, gs } from "@/lib/format";
import { updateSettingsAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Configuración · Panel de Administración" };

// Rangos (deben coincidir con la validación del backend en src/app/actions/admin.ts)
const META: Record<SettingKey, { min: number; max: number; step?: number; help: string; suffix: string }> = {
  commissionPct: { min: 0, max: 50, suffix: "%", help: "Porcentaje que retiene AulaLive de cada clase completada. El profesor recibe el resto." },
  minWithdrawal: { min: 10_000, max: 50_000_000, step: 1000, suffix: "Gs.", help: "Importe mínimo que un profesor puede solicitar por retiro." },
  holdMinutes: { min: 5, max: 60, suffix: "min", help: "Tiempo que se reserva el horario mientras el alumno completa el pago." },
  releaseHours: { min: 0, max: 720, suffix: "h", help: "Período de seguridad tras completar la clase antes de pasar el saldo a disponible." },
  classroomEarlyMinutes: { min: 0, max: 120, suffix: "min", help: "Minutos antes del inicio en que se habilita el ingreso al aula virtual." },
  processorFeePct: { min: 0, max: 20, suffix: "%", help: "Costo estimado de la pasarela, registrado en cada orden por separado." },
};

export default async function SettingsAdminPage() {
  const me = await requireUser(ADMIN_ROLES);
  const manage = can.manageSettings(me.role);
  const [settings, rows] = await Promise.all([getSettings(), db.setting.findMany()]);
  const keys = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
  const lastUpdate = rows.reduce<Date | null>((a, r) => (!a || r.updatedAt > a ? r.updatedAt : a), null);
  const teacherPct = 100 - settings.commissionPct;

  return (
    <>
      <PageHeader title="Configuración" subtitle="Parámetros del negocio · se aplican a nuevas operaciones" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy-900"><Settings2 className="h-5 w-5 text-brand-600" />Parámetros</h2>
            {lastUpdate && <span className="text-xs text-slate-400">Última modificación: {fmtDateTime(lastUpdate)}</span>}
          </div>
          {!manage && (
            <p className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              <Lock className="h-4 w-4" />Solo un Super Admin puede modificar la configuración.
            </p>
          )}
          <ActionForm action={updateSettingsAction}>
            <fieldset disabled={!manage} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {keys.map((k) => {
                const m = META[k];
                return (
                  <div key={k} className="rounded-xl border border-slate-100 p-4">
                    <label className="label" htmlFor={k}>{SETTING_LABELS[k]}</label>
                    <div className="relative">
                      <input
                        id={k}
                        name={k}
                        type="number"
                        inputMode="numeric"
                        required
                        min={m.min}
                        max={m.max}
                        step={m.step ?? 1}
                        defaultValue={settings[k]}
                        className="input pr-14"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">{m.suffix}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{m.help}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Rango: {m.min.toLocaleString("es-PY")}–{m.max.toLocaleString("es-PY")} · Predeterminado: {Number(DEFAULT_SETTINGS[k]).toLocaleString("es-PY")}
                    </p>
                  </div>
                );
              })}
            </fieldset>
            {manage && (
              <div className="mt-5 flex justify-end">
                <SubmitButton>Guardar configuración</SubmitButton>
              </div>
            )}
          </ActionForm>
        </section>

        <aside className="space-y-4">
          <div className="rounded-[1.1rem] bg-brand-gradient p-5 text-white shadow-lg">
            <p className="text-xs font-semibold text-white/80">División actual por clase</p>
            <p className="mt-1 text-3xl font-bold">{teacherPct}% / {settings.commissionPct}%</p>
            <p className="mt-1 text-sm text-white/85">Profesor / AulaLive</p>
            <p className="mt-3 text-xs text-white/80">Ej.: clase de {gs(150000)} → profesor {gs(150000 - Math.round((150000 * settings.commissionPct) / 100))}, AulaLive {gs(Math.round((150000 * settings.commissionPct) / 100))}.</p>
          </div>
          <div className="card p-5">
            <p className="flex items-center gap-2 text-sm font-bold text-navy-900"><Info className="h-4 w-4 text-brand-600" />Costo del procesador</p>
            <p className="mt-2 text-sm text-slate-600">
              El costo de la pasarela de pagos (QR / tarjeta) se registra <b>aparte</b> en cada orden de pago y <b>no se mezcla</b> con la comisión
              del {settings.commissionPct}%: el profesor siempre recibe su {teacherPct}% calculado sobre el precio de la clase.
            </p>
          </div>
          <div className="card p-5 text-sm text-slate-600">
            <p className="font-bold text-navy-900">Alcance de los cambios</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>La comisión se aplica al liquidar cada clase completada.</li>
              <li>Los precios de reservas ya creadas no se modifican.</li>
              <li>Cada cambio queda registrado en la auditoría con valor anterior y nuevo.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
