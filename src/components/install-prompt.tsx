"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { LogoMark } from "./ui";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "aulalive:install-dismissed";
const DISMISS_DAYS = 7;

/** Invitación a instalar la app en el celular (Android: botón; iPhone: instrucciones). */
export function InstallPrompt({ raised = false }: { raised?: boolean }) {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    try {
      const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (until > Date.now()) return;
    } catch {
      // Sin almacenamiento local: se puede mostrar igual.
    }
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isIos && isMobile) {
      timer = setTimeout(() => {
        setIos(true);
        setShow(true);
      }, 4000);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      if (isMobile) timer = setTimeout(() => setShow(true), 4000);
    };
    const onInstalled = () => setShow(false);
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

  return (
    <div
      role="dialog"
      aria-label="Instalar AulaLive"
      data-float-raise
      className={`fixed inset-x-3 ${raised ? "bottom-[calc(env(safe-area-inset-bottom)+5.25rem)]" : "bottom-[calc(env(safe-area-inset-bottom)+0.75rem)]"} right-20 z-50 flex items-center gap-3 rounded-2xl bg-ink p-3 text-white shadow-2xl shadow-black/30 animate-[rise_.35s_ease-out] sm:hidden`}
    >
      <LogoMark className="h-11 w-11 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-tight">Instalá la app AulaLive</p>
        {ios ? (
          <p className="mt-0.5 text-xs text-brand-200">
            Tocá <Share className="inline h-3.5 w-3.5 align-[-2px]" /> y luego “Agregar a inicio”.
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-brand-200">Entrá a tus clases con un toque.</p>
        )}
      </div>
      {!ios && (
        <button type="button" onClick={install} className="flex shrink-0 items-center gap-1 rounded-xl bg-coral-500 px-3 py-2 text-xs font-bold text-ink">
          <Download className="h-4 w-4" /> Instalar
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Cerrar" className="shrink-0 rounded-full p-1 text-brand-200 hover:bg-white/10 hover:text-white">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
