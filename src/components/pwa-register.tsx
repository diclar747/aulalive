"use client";

import { useEffect } from "react";

/** Registra el service worker (conexiones seguras). En desarrollo no guarda caché, solo recibe notificaciones push. */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    const url = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";
    navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sin service worker el sitio funciona igual; solo no hay modo sin conexión ni notificaciones push.
    });
  }, []);
  return null;
}
