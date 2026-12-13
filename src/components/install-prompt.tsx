"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { BellRing, Download, MonitorSmartphone, PlusSquare, Share, X, Zap } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "aulalive:install-dismissed";
const INSTALLED_KEY = "aulalive:installed";
const DISMISS_DAYS = 5;

const BENEFITS = [
  { icon: Zap, text: "Entrás a tus clases con un toque" },
  { icon: BellRing, text: "Avisos 10 minutos antes de cada clase" },
  { icon: MonitorSmartphone, text: "Pantalla completa, como una app" },
];

function blocked() {
  try {
    return localStorage.getItem(INSTALLED_KEY) === "1" || Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
  } catch {
    return false;
  }
}

/**
 * Invitación a instalar AulaLive como app (PWA). Android/computadora: botón que abre el instalador
 * del navegador. iPhone: pasos con Compartir → Agregar a inicio. Una vez instalada no aparece más.
 */
export function InstallPrompt({ raised = false }: { raised?: boolean }) {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || blocked()) return;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isSafari = /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isIos && isSafari) {
      timer = setTimeout(() => {
        setIos(true);
        setShow(true);
      }, 3000);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      clearTimeout(timer);
      timer = setTimeout(() => setShow(true), 3000);
    };
    const onInstalled = () => {
      setShow(false);
      try {
        localStorage.setItem(INSTALLED_KEY, "1");
      } catch {
        // Ignorar.
      }
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 86_400_000));
    } catch {
      // Ignorar.
    }
  }

  async function install() {
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    setEvent(null);
    if (outcome === "accepted") setShow(false);
    else dismiss();
  }

  if (!show || (!event && !ios)) return null;

  const position = raised
    ? "bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] lg:bottom-6 lg:left-[18rem]"
    : "bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:bottom-6 sm:left-6";

  return (
    <div
      role="dialog"
      aria-label="Instalar AulaLive"
      data-install-prompt
      data-float-raise
      className={`fixed inset-x-3 ${position} z-[56] mx-auto max-w-md overflow-hidden rounded-3xl bg-navy-900 text-white shadow-2xl shadow-navy-950/40 ring-1 ring-white/10 animate-[rise_.35s_ease-out] sm:inset-x-auto sm:mx-0 sm:w-[23rem]`}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-500/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-coral-500/20 blur-3xl" />
      <div className="relative p-5">
        <button type="button" onClick={dismiss} aria-label="Cerrar" className="absolute right-3 top-3 rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-3.5">
          <Image src="/icons/icon-192.png" alt="" width={56} height={56} className="h-14 w-14 rounded-2xl shadow-lg shadow-black/30 ring-1 ring-white/15" />
          <div>
            <p className="text-lg font-extrabold leading-tight">Instalá la app AulaLive</p>
            <p className="text-xs text-brand-200">Gratis · liviana · sin tienda de apps</p>
          </div>
        </div>

        {ios ? (
          <ol className="mt-4 space-y-2.5 text-sm">
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold">1</span>
              Tocá <Share className="h-4 w-4 text-coral-400" /> <b>Compartir</b> abajo en Safari
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold">2</span>
              Elegí <PlusSquare className="h-4 w-4 text-coral-400" /> <b>Agregar a inicio</b>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold">3</span>
              Abrí AulaLive desde el ícono de tu pantalla
            </li>
          </ol>
        ) : (
          <ul className="mt-4 space-y-2">
            {BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5 text-sm text-brand-100">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10"><Icon className="h-4 w-4 text-coral-400" /></span>
                {text}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex gap-2">
          {ios ? (
            <button type="button" onClick={dismiss} className="btn btn-accent flex-1">Entendido</button>
          ) : (
            <>
              <button type="button" onClick={install} className="btn btn-accent flex-1">
                <Download className="h-4 w-4" /> Instalar app
              </button>
              <button type="button" onClick={dismiss} className="rounded-xl px-4 text-sm font-semibold text-brand-200 hover:bg-white/10 hover:text-white">
                Ahora no
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
