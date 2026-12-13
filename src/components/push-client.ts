/** Lógica del navegador para las notificaciones push propias de AulaLive (Web Push estándar). */

export type PushState = "unsupported" | "ios-needs-install" | "denied" | "default" | "granted-off" | "on";

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function pushSupported() {
  return typeof window !== "undefined" && window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function keyToBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) {
    const url = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";
    await navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" });
  }
  return navigator.serviceWorker.ready;
}

async function save(sub: PushSubscription) {
  const res = await fetch("/api/v1/push", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) throw new Error("No se pudo guardar la suscripción");
}

/** Estado actual en este dispositivo. */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return isIos() && !isStandalone() ? "ios-needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "default") return "default";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub ? "on" : "granted-off";
}

/** Pide permiso (debe llamarse desde un toque/clic) y suscribe este dispositivo. */
export async function enablePush(publicKey: string): Promise<PushState> {
  if (!pushSupported()) return pushState();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "default";
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  await save(sub);
  return "on";
}

/** Desactiva las notificaciones en este dispositivo. */
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  await fetch("/api/v1/push", {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Si ya hay permiso, asegura que el dispositivo esté suscripto y asociado al usuario que inició sesión. */
export async function syncPush(publicKey: string) {
  if (!pushSupported() || Notification.permission !== "granted") return;
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  await save(sub);
}

export async function sendTestPush() {
  const res = await fetch("/api/v1/push/test", { method: "POST", credentials: "same-origin" });
  return (await res.json().catch(() => ({}))) as { ok?: boolean; delivered?: number; error?: string };
}
