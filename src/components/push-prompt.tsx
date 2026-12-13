"use client";

import { useEffect, useState } from "react";
import { BellRing, CalendarClock, CheckCircle2, PlusSquare, Share, Wallet, X } from "lucide-react";
import { enablePush, isStandalone, pushState, sendTestPush, syncPush, type PushState } from "./push-client";

const DISMISS_KEY = "aulalive:push-dismissed";
const DISMISS_DAYS = 3;

type Role = "STUDENT" | "TEACHER" | "STAFF";

const COPY: Record<Role, { icon: typeof BellRing; text: string }[]> = {
  STUDENT: [
    { icon: CalendarClock, text: "10 minutos antes de cada clase, y cuando el profe entra al aula" },
    { icon: CheckCircle2, text: "Reservas y pagos confirmados" },
    { icon: BellRing, text: "Cambios o cancelaciones de tus clases" },
  ],
  TEACHER: [
    { icon: Wallet, text: "Cuando un alumno te reserva y paga" },
    { icon: CalendarClock, text: "10 minutos antes de cada clase" },
    { icon: CheckCircle2, text: "Retiros acreditados, reseñas y aprobación de tu perfil" },
  ],
  STAFF: [
    { icon: Wallet, text: "Solicitudes de retiro y cuentas por verificar" },
    { icon: CheckCircle2, text: "Profesores nuevos y perfiles para revisar" },
    { icon: BellRing, text: "Todas las novedades del sistema al instante" },
  ],
};

function dismissedRecently() {
  try {
    return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
  } catch {
    return false;
  }
}

/** Invitación a activar las notificaciones push (aparece al iniciar sesión, hasta que se activan). */
export function PushPrompt({ publicKey, role }: { publicKey: string; role: Role }) {
  const [state, setState] = useState<PushState | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    pushState().then((s) => {
      if (cancelled) return;
      setState(s);
      if (s === "on" || s === "granted-off") {
        // Ya dio permiso: se asegura en silencio que este dispositivo quede asociado a su cuenta.
        syncPush(publicKey).catch(() => {});
        return;
      }
      if (s === "unsupported" || s === "denied" || dismissedRecently()) return;
      // Espera a que no esté abierto el aviso de instalar la app, para no tapar uno con otro.
      const tryShow = (attempt: number) => {
        timer = setTimeout(() => {
          if (cancelled) return;
          if (document.querySelector("[data-install-prompt]") && attempt < 20) tryShow(attempt + 1);
          else setVisible(true);
        }, attempt === 0 ? 1500 : 3000);
      };
      tryShow(0);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [publicKey]);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 86_400_000));
    } catch {
      // Ignorar.
    }
  }

  async function activate() {
    setBusy(true);
    try {
      const s = await enablePush(publicKey);
      setState(s);
      if (s === "on") {
        setDone(true);
        await sendTestPush().catch(() => {});
        setTimeout(() => setVisible(false), 3500);
      } else if (s === "denied") {
        setVisible(false);
      }
    } catch {
      setState("default");
    } finally {
      setBusy(false);
    }
  }

  if (!visible || !state) return null;
  const iosInstall = state === "ios-needs-install" && !isStandalone();

  return (
    <div
      role="dialog"
      aria-label="Activar notificaciones"
      data-push-prompt
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[55] mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl shadow-navy-950/25 ring-1 ring-slate-200 animate-[rise_.35s_ease-out] lg:inset-x-auto lg:bottom-6 lg:left-[18rem] lg:mx-0 lg:w-[24rem]"
    >
      <div className="relative bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700 px-5 pb-5 pt-5 text-white">
        <button type="button" onClick={dismiss} aria-label="Cerrar" className="absolute right-3 top-3 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-3">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-coral-500 text-ink shadow-lg shadow-coral-500/30">
            <BellRing className="h-6 w-6" />
            <span className="absolute -right-1 -top-1 h-3.5 w-3.5 animate-ping rounded-full bg-white/80" />
          </span>
          <div>
            <p className="text-lg font-extrabold leading-tight">{done ? "¡Notificaciones activadas!" : "Activá las notificaciones"}</p>
            <p className="text-sm text-brand-100">{done ? "Te mandamos una de prueba 🔔" : "Para no perderte ninguna clase"}</p>
          </div>
        </div>
      </div>
      {!done && (
        <div className="px-5 pb-5 pt-4">
          {iosInstall ? (
            <>
              <p className="text-sm text-slate-600">En iPhone, las notificaciones funcionan con la app instalada:</p>
              <ol className="mt-3 space-y-2 text-sm text-navy-900">
                <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">1</span> Tocá <Share className="h-4 w-4 text-brand-600" /> <b>Compartir</b></li>
                <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">2</span> Elegí <PlusSquare className="h-4 w-4 text-brand-600" /> <b>Agregar a inicio</b></li>
                <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">3</span> Abrí AulaLive desde el ícono y activalas</li>
              </ol>
              <button type="button" onClick={dismiss} className="btn btn-primary mt-4 w-full">Entendido</button>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-navy-900">Te avisamos al instante:</p>
              <ul className="mt-2 space-y-2">
                {COPY[role].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-start gap-2.5 text-sm text-slate-600">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {text}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={activate} disabled={busy} className="btn btn-accent flex-1">
                  <BellRing className="h-4 w-4" /> {busy ? "Activando…" : "Activar notificaciones"}
                </button>
                <button type="button" onClick={dismiss} className="btn btn-ghost">Ahora no</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
