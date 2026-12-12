"use client";

import { useEffect } from "react";

/** Registra el service worker (solo en producción y en conexiones seguras). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sin service worker el sitio funciona igual; solo no se puede usar sin conexión.
    });
  }, []);
  return null;
}
