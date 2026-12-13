import "server-only";
import crypto from "node:crypto";
import { db } from "./db";

/**
 * Notificaciones push propias, implementadas con el estándar Web Push usando solo `node:crypto`
 * (sin librerías ni cuentas de terceros):
 *  - RFC 8292 (VAPID): el servidor firma cada envío con su propia clave ES256.
 *  - RFC 8291 + RFC 8188 (aes128gcm): el contenido viaja cifrado de punta a punta; el servicio
 *    push del navegador (el que trae Chrome, Firefox o Safari) solo ve bytes cifrados.
 * Las claves se generan una sola vez y se guardan en la tabla Setting (o se toman de
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY si están definidas).
 */

export type PushMessage = { title: string; body?: string; url?: string; tag?: string; urgent?: boolean };

type VapidKeys = { publicKey: string; privateKey: crypto.KeyObject };

const SETTING_PUBLIC = "push.vapidPublicKey";
const SETTING_PRIVATE = "push.vapidPrivateKey";
const SUBJECT = process.env.VAPID_SUBJECT || "mailto:soporte@aulalive.com.py";
const MAX_FAILURES = 5;

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");

let keysPromise: Promise<VapidKeys> | null = null;

function toKeys(publicKey: string, privateD: string): VapidKeys {
  const pub = fromB64u(publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("Clave pública VAPID inválida");
  const privateKey = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: privateD },
    format: "jwk",
  });
  return { publicKey, privateKey };
}

async function loadKeys(): Promise<VapidKeys> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return toKeys(process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  }
  const read = async () => {
    const rows = await db.setting.findMany({ where: { key: { in: [SETTING_PUBLIC, SETTING_PRIVATE] } } });
    const pub = rows.find((r) => r.key === SETTING_PUBLIC)?.value;
    const priv = rows.find((r) => r.key === SETTING_PRIVATE)?.value;
    return pub && priv ? toKeys(pub, priv) : null;
  };
  const existing = await read();
  if (existing) return existing;
  // Primera vez: se generan y guardan. Si otro proceso se adelantó, se usan las suyas.
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const pub = b64u(ecdh.getPublicKey());
  const priv = b64u(ecdh.getPrivateKey());
  try {
    await db.$transaction([
      db.setting.create({ data: { key: SETTING_PRIVATE, value: priv } }),
      db.setting.create({ data: { key: SETTING_PUBLIC, value: pub } }),
    ]);
  } catch {
    // Carrera con otro proceso: se leen las que quedaron guardadas.
  }
  const saved = await read();
  if (!saved) throw new Error("No se pudieron guardar las claves VAPID");
  return saved;
}

function vapidKeys() {
  if (!keysPromise) keysPromise = loadKeys().catch((e) => ((keysPromise = null), Promise.reject(e)));
  return keysPromise;
}

/** Clave pública que el navegador necesita para suscribirse (applicationServerKey). */
export async function vapidPublicKey() {
  return (await vapidKeys()).publicKey;
}

function hmac(key: Buffer, data: Buffer) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

/** Cifra el contenido según RFC 8291 (encabezado aes128gcm de RFC 8188, un solo registro). */
export function encryptPushPayload(payload: Buffer, p256dh: string, authSecret: string) {
  const uaPublic = fromB64u(p256dh);
  const auth = fromB64u(authSecret);
  if (uaPublic.length !== 65 || auth.length < 16) throw new Error("Suscripción con claves inválidas");
  const ecdh = crypto.createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);

  // IKM = HKDF(auth, ecdh_secret, "WebPush: info" || 0 || ua_public || as_public, 32)
  const prkKey = hmac(auth, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  // CEK y NONCE = HKDF(salt, IKM, ...)
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  // 0x02 = delimitador del último (y único) registro, sin relleno
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
}

/** Token VAPID (JWT ES256) para el origen del servicio push del navegador. */
function vapidToken(endpoint: string, keys: VapidKeys) {
  const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(
    Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })),
  );
  const signature = crypto.sign("sha256", Buffer.from(`${header}.${claims}`), { key: keys.privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${b64u(signature)}`;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

async function sendOne(sub: Sub, msg: PushMessage, keys: VapidKeys) {
  const payload = Buffer.from(
    JSON.stringify({ title: msg.title, body: msg.body ?? "", url: msg.url ?? "/panel", tag: msg.tag, ts: Date.now() }),
  );
  let res: Response;
  try {
    res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${vapidToken(sub.endpoint, keys)}, k=${keys.publicKey}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(msg.urgent ? 900 : 86_400),
        Urgency: msg.urgent ? "high" : "normal",
      },
      body: new Uint8Array(encryptPushPayload(payload, sub.p256dh, sub.auth)),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    await db.pushSubscription.updateMany({ where: { id: sub.id }, data: { failures: { increment: 1 } } });
    console.warn("[push] sin respuesta del servicio push:", (e as Error).message);
    return false;
  }
  if (res.ok) {
    await db.pushSubscription.updateMany({ where: { id: sub.id }, data: { failures: 0, lastSuccessAt: new Date() } });
    return true;
  }
  if (res.status === 404 || res.status === 410) {
    // El dispositivo canceló la suscripción (app desinstalada, permiso quitado, etc.)
    await db.pushSubscription.deleteMany({ where: { id: sub.id } });
  } else {
    const updated = await db.pushSubscription.update({ where: { id: sub.id }, data: { failures: { increment: 1 } } }).catch(() => null);
    if (updated && updated.failures >= MAX_FAILURES) await db.pushSubscription.deleteMany({ where: { id: sub.id } });
    console.warn(`[push] el servicio respondió ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  }
  return false;
}

/** Envía una notificación push a todos los dispositivos del usuario. Devuelve cuántos la recibieron. */
export async function sendPushToUser(userId: string, msg: PushMessage) {
  const subs = await db.pushSubscription.findMany({ where: { userId }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
  if (subs.length === 0) return 0;
  const keys = await vapidKeys();
  const results = await Promise.all(subs.map((s) => sendOne(s, msg, keys)));
  return results.filter(Boolean).length;
}

/** Servicios push de los navegadores (Chrome/Android, Firefox, Safari/iPhone, Edge/Windows). */
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

/** Solo se aceptan endpoints de esos servicios (evita que el servidor haga pedidos a direcciones arbitrarias). */
export function isValidPushEndpoint(endpoint: string) {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.port) return false;
    return PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
