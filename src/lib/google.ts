import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { SignJWT, createRemoteJWKSet, jwtVerify } from "jose";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { audit, notify } from "./audit";
import { AVATAR_MAX_BYTES, saveAvatar } from "./avatars";
import { slugify } from "./format";
import { SITE_URL } from "./seo";

/**
 * Inicio de sesión con Google (OAuth 2.0 + OpenID Connect, flujo "authorization code" con PKCE).
 * Variables: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET. Sin ellas los botones de Google no se muestran.
 * URI de redirección autorizada en Google Cloud: `${APP_URL}/api/v1/auth/google/callback`.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
export const GOOGLE_STATE_COOKIE = "aulalive_google";
export const GOOGLE_STATE_PATH = "/api/v1/auth/google";
const STATE_MINUTES = 10;

export type GoogleRole = Extract<Role, "STUDENT" | "TEACHER">;

/** Lee la variable sin espacios ni comillas alrededor (errores comunes al pegarla en un panel). */
function envClean(name: "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET") {
  return (process.env[name] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}
const clientId = () => envClean("GOOGLE_CLIENT_ID");
const clientSecret = () => envClean("GOOGLE_CLIENT_SECRET");

export function googleEnabled() {
  return Boolean(clientId() && clientSecret());
}

export function googleRedirectUri() {
  return `${SITE_URL}/api/v1/auth/google/callback`;
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET no configurado (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

const b64url = (buf: Buffer) => buf.toString("base64url");

export type GoogleState = { state: string; verifier: string; nonce: string; role: GoogleRole; next: string | null };

/** Arma la dirección de Google y el valor (firmado) de la cookie que guarda state, PKCE, nonce, rol y destino. */
export async function startGoogleLogin(role: GoogleRole, next: string | null) {
  const st: GoogleState = { state: b64url(randomBytes(24)), verifier: b64url(randomBytes(48)), nonce: b64url(randomBytes(24)), role, next };
  const challenge = b64url(createHash("sha256").update(st.verifier).digest());
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: st.state,
    nonce: st.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    access_type: "online",
  }).toString();
  const cookie = await new SignJWT({ ...st }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${STATE_MINUTES}m`).sign(secret());
  return { url: url.toString(), cookie, maxAge: STATE_MINUTES * 60 };
}

export async function readGoogleState(cookie: string | undefined): Promise<GoogleState | null> {
  if (!cookie) return null;
  try {
    const { payload } = await jwtVerify(cookie, secret());
    const role = payload.role === "TEACHER" ? "TEACHER" : "STUDENT";
    if (typeof payload.state !== "string" || typeof payload.verifier !== "string" || typeof payload.nonce !== "string") return null;
    return { state: payload.state, verifier: payload.verifier, nonce: payload.nonce, role, next: typeof payload.next === "string" ? payload.next : null };
  } catch {
    return null;
  }
}

export type GoogleProfile = { sub: string; email: string; name: string; picture: string | null };

/** Canjea el código por el id_token y lo verifica (firma de Google, emisor, audiencia, vencimiento y nonce). */
export async function exchangeGoogleCode(code: string, st: GoogleState): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: st.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) {
    // Google responde {error, error_description} (p. ej. "invalid_client" si el secreto no coincide); no incluye datos sensibles
    const detail = (await res.json().catch(() => null)) as { error?: string; error_description?: string } | null;
    throw new Error(`Google token ${res.status} ${detail?.error ?? ""} ${detail?.error_description ?? ""}`.trim());
  }
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Google no devolvió id_token");
  const { payload } = await jwtVerify(id_token, JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId(),
  });
  if (payload.nonce !== st.nonce) throw new Error("nonce inválido");
  if (typeof payload.sub !== "string" || typeof payload.email !== "string") throw new Error("Perfil incompleto");
  if (payload.email_verified !== true) throw new UnverifiedEmailError();
  const email = payload.email.trim().toLowerCase();
  const name = (typeof payload.name === "string" && payload.name.trim()) || email.split("@")[0];
  return { sub: payload.sub, email, name: name.slice(0, 80), picture: typeof payload.picture === "string" ? payload.picture : null };
}

export class UnverifiedEmailError extends Error {}

/** Descarga la foto de Google (solo de sus servidores de imágenes) y la guarda como foto de perfil. Si falla, sigue sin foto. */
async function importGooglePicture(userId: string, picture: string) {
  try {
    const u = new URL(picture);
    if (u.protocol !== "https:" || !u.hostname.endsWith(".googleusercontent.com")) return;
    // Pedimos la foto en buena resolución (las de Google terminan en "=s96-c")
    const big = picture.replace(/=s\d+(-c)?$/, "=s480-c");
    const res = await fetch(big, { signal: AbortSignal.timeout(8_000), redirect: "error", cache: "no-store" });
    if (!res.ok) return;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > AVATAR_MAX_BYTES) return;
    await saveAvatar(userId, buf);
  } catch {
    // La foto es opcional: el ingreso continúa aunque no se pueda descargar
  }
}

export type GoogleSignIn = { userId: string; role: Role; status: string; created: boolean };

/**
 * Busca la cuenta por Google (sub) o por correo (Google lo verificó) y la vincula; si no existe la crea con el rol elegido.
 * Las cuentas existentes conservan su rol: el rol elegido solo se usa al crear la cuenta.
 */
export async function signInWithGoogle(p: GoogleProfile, role: GoogleRole): Promise<GoogleSignIn> {
  const existing = (await db.user.findUnique({ where: { googleSub: p.sub } })) ?? (await db.user.findUnique({ where: { email: p.email } }));
  if (existing) {
    await db.user.update({
      where: { id: existing.id },
      data: { googleSub: p.sub, emailVerifiedAt: existing.emailVerifiedAt ?? new Date() },
    });
    if (!existing.avatarUrl && p.picture) await importGooglePicture(existing.id, p.picture);
    if (!existing.googleSub) await audit(existing.id, "user.google_link", "user", existing.id, {});
    return { userId: existing.id, role: existing.role, status: existing.status, created: false };
  }

  const user = await db.user.create({
    data: {
      name: p.name,
      email: p.email,
      googleSub: p.sub,
      passwordHash: "", // sin contraseña: ingresa con Google
      emailVerifiedAt: new Date(),
      role,
      ...(role === "TEACHER"
        ? { teacher: { create: { slug: `${slugify(p.name) || "profesor"}-${Math.random().toString(36).slice(2, 6)}`, status: "DRAFT" } } }
        : {}),
    },
  });
  if (p.picture) await importGooglePicture(user.id, p.picture);
  await audit(user.id, "user.register", "user", user.id, { role, via: "google", termsAcceptedAt: new Date().toISOString() });
  if (role === "TEACHER") {
    const admins = await db.user.findMany({ where: { role: { in: ["SUPER_ADMIN", "MODERATOR"] }, status: "ACTIVE" }, select: { id: true } });
    for (const a of admins) {
      await notify(a.id, "Nuevo profesor registrado", `${p.name} creó su cuenta de profesor con Google. Cuando envíe su perfil vas a poder revisarlo.`, "/panel/admin/profesores");
    }
  }
  return { userId: user.id, role: user.role, status: user.status, created: true };
}
