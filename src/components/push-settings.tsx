"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Send, Smartphone } from "lucide-react";
import { disablePush, enablePush, pushState, sendTestPush, type PushState } from "./push-client";

const LABEL: Record<PushState, { title: string; text: string; tone: string }> = {
  on: { title: "Activadas en este dispositivo", text: "Te avisamos de clases (10 minutos antes), reservas, pagos y retiros.", tone: "bg-emerald-100 text-emerald-700" },
  default: { title: "Desactivadas", text: "Activalas para recibir avisos aunque no tengas AulaLive abierto.", tone: "bg-amber-100 text-amber-700" },
  "granted-off": { title: "Desactivadas", text: "Activalas para recibir avisos aunque no tengas AulaLive abierto.", tone: "bg-amber-100 text-amber-700" },
  denied: {
    title: "Bloqueadas en el navegador",
    text: "Tocá el candado junto a la dirección del sitio → Notificaciones → Permitir, y recargá la página.",
    tone: "bg-rose-100 text-rose-700",
  },
  "ios-needs-install": {
    title: "Instalá la app para activarlas",
    text: "En iPhone: Compartir → Agregar a inicio, y abrí AulaLive desde el ícono.",
    tone: "bg-amber-100 text-amber-700",
  },
  unsupported: { title: "No disponibles en este navegador", text: "Probá con Chrome, Edge, Firefox o Safari actualizados.", tone: "bg-slate-100 text-slate-600" },
};

/** Tarjeta para activar/desactivar las notificaciones push en el dispositivo actual. */
export function PushSettings({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    pushState().then(setState);
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMsg("");
    try {
      await fn();
    } catch {
      setMsg("No se pudo completar. Probá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (!state) return null;
  const info = LABEL[state];
  const on = state === "on";

  return (
    <section className="card mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${on ? "bg-emerald-100 text-emerald-600" : "bg-brand-100 text-brand-600"}`}>
        {on ? <BellRing className="h-6 w-6" /> : <Smartphone className="h-6 w-6" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-bold text-navy-900">
          Notificaciones push <span className={`badge ${info.tone}`}>{info.title}</span>
        </p>
        <p className="mt-0.5 text-sm text-slate-500">{info.text}</p>
        {msg && <p className="mt-1 text-sm font-medium text-brand-700">{msg}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {on ? (
          <>
            <button
              type="button"
              disabled={busy}
              className="btn btn-outline btn-sm"
              onClick={() =>
                run(async () => {
                  const r = await sendTestPush();
                  setMsg(r.ok ? "¡Listo! Revisá la notificación de prueba." : r.error ?? "No llegó a ningún dispositivo. Probá desactivar y activar.");
                })
              }
            >
              <Send className="h-4 w-4" /> Enviar prueba
            </button>
            <button type="button" disabled={busy} className="btn btn-ghost btn-sm" onClick={() => run(async () => { await disablePush(); setState(await pushState()); })}>
              <BellOff className="h-4 w-4" /> Desactivar
            </button>
          </>
        ) : state === "default" || state === "granted-off" ? (
          <button
            type="button"
            disabled={busy}
            className="btn btn-accent btn-sm"
            onClick={() =>
              run(async () => {
                const s = await enablePush(publicKey);
                setState(s);
                if (s === "on") {
                  await sendTestPush().catch(() => {});
                  setMsg("¡Activadas! Te mandamos una notificación de prueba.");
                }
              })
            }
          >
            <BellRing className="h-4 w-4" /> Activar
          </button>
        ) : null}
      </div>
    </section>
  );
}
