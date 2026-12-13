"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, homeFor, verifyPassword } from "@/lib/auth";
import { audit, notify } from "@/lib/audit";
import { slugify } from "@/lib/format";
import { parseTeacherSubjects } from "@/lib/teacher-subjects";
import type { FormState } from "@/components/form";

// ───────────── Límite de intentos (en memoria, por proceso) ─────────────
// Ventana fija por clave (correo / IP). El contador se incrementa ANTES de verificar la contraseña,
// así las solicitudes en paralelo no pueden saltarse el límite. Map acotado (LRU simple).
// Con varias instancias de Node cada una lleva su propio contador: para escalar horizontalmente usar Redis.

const WINDOW_MS = 15 * 60_000;
const MAX_KEYS = 10_000;
const LIMITS = { loginEmail: 5, loginIp: 50, registerIp: 10 } as const;

type Bucket = { n: number; start: number };
const buckets = new Map<string, Bucket>();

/** Cuenta un intento para `key`; devuelve true si superó `limit` dentro de la ventana. */
function hit(key: string, limit: number, now = Date.now()): boolean {
  let b = buckets.get(key);
  if (!b || now - b.start >= WINDOW_MS) b = { n: 0, start: now };
  b.n++;
  buckets.delete(key); // re-inserta al final (más reciente)
  buckets.set(key, b);
  while (buckets.size > MAX_KEYS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
  return b.n > limit;
}

function reset(key: string) {
  buckets.delete(key);
}

/** Descuenta un intento exitoso (una IP compartida, p. ej. un colegio, no se bloquea por ingresos válidos). */
function undo(key: string) {
  const b = buckets.get(key);
  if (b && b.n > 0) b.n--;
}

/**
 * IP del cliente detrás de Nginx. Con `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`
 * la ÚLTIMA entrada es la que agregó Nginx (las anteriores las controla el cliente).
 */
async function clientIp() {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || h.get("x-real-ip")?.trim() || "unknown";
}

/** Hash de relleno: verificar contra él cuando el correo no existe iguala los tiempos de respuesta. */
let dummyHash: Promise<string> | null = null;
function getDummyHash() {
  dummyHash ??= hashPassword(`dummy-${Math.random()}-${Date.now()}`);
  return dummyHash;
}

/** Solo rutas internas: rechaza `//host`, `/\host`, esquemas y caracteres de control. */
function safeNext(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || /[\u0000-\u001f\\]/.test(raw)) return null;
  try {
    const base = "http://aulalive.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return null;
    return u.pathname + u.search + u.hash;
  } catch {
    return null;
  }
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(fd.get("password") ?? "").slice(0, 1024);
  const ip = await clientIp();
  const emailKey = `login-email:${email}`;
  const ipKey = `login-ip:${ip}`;
  const blockedEmail = hit(emailKey, LIMITS.loginEmail);
  const blockedIp = hit(ipKey, LIMITS.loginIp);
  if (blockedEmail || blockedIp) return { error: "Demasiados intentos. Esperá unos minutos." };

  const user = email ? await db.user.findUnique({ where: { email } }) : null;
  let ok = false;
  if (user) ok = await verifyPassword(user.passwordHash, password);
  else await verifyPassword(await getDummyHash(), password); // mismo costo que un usuario real
  if (!user || !ok) return { error: "Correo o contraseña incorrectos." };
  if (user.status !== "ACTIVE") return { error: "Tu cuenta está suspendida. Contactá a soporte." };
  reset(emailKey);
  undo(ipKey);
  await createSession(user.id, (await headers()).get("user-agent"));
  redirect(safeNext(String(fd.get("next") ?? "")) ?? homeFor(user.role));
}

const registerSchema = z.object({
  name: z.string().trim().min(3, "Ingresá tu nombre completo"),
  email: z.string().trim().toLowerCase().email("Correo inválido"),
  phone: z.string().trim().optional(),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "La contraseña admite hasta 128 caracteres")
    .regex(/[A-Za-z]/, "La contraseña debe incluir letras")
    .regex(/\d/, "La contraseña debe incluir números"),
});

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const role = fd.get("role") === "TEACHER" ? "TEACHER" : "STUDENT";
  if (hit(`register-ip:${await clientIp()}`, LIMITS.registerIp)) return { error: "Demasiados intentos. Esperá unos minutos." };
  const parsed = registerSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!fd.get("terms")) return { error: "Debés aceptar los términos y la política de privacidad." };
  const { name, email, phone, password } = parsed.data;
  let subjectIds: string[] = [];
  if (role === "TEACHER") {
    const subjects = await parseTeacherSubjects(fd);
    if ("error" in subjects) return { error: subjects.error };
    subjectIds = subjects.ids;
  }
  if (await db.user.findUnique({ where: { email } })) return { error: "Ya existe una cuenta con ese correo." };
  const passwordHash = await hashPassword(password);
  const user = await db.user.create({
    data: {
      name,
      email,
      phone: phone || null,
      passwordHash,
      role,
      ...(role === "TEACHER"
        ? {
            teacher: {
              create: {
                slug: `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`,
                status: "DRAFT",
                subjects: { connect: subjectIds.map((id) => ({ id })) },
              },
            },
          }
        : {}),
    },
  });
  await audit(user.id, "user.register", "user", user.id, { role, termsAcceptedAt: new Date().toISOString(), ...(subjectIds.length ? { subjects: subjectIds.length } : {}) });
  if (role === "TEACHER") {
    const admins = await db.user.findMany({ where: { role: { in: ["SUPER_ADMIN", "MODERATOR"] }, status: "ACTIVE" }, select: { id: true } });
    for (const a of admins) {
      await notify(a.id, "Nuevo profesor registrado", `${name} creó su cuenta de profesor. Cuando envíe su perfil vas a poder revisarlo.`, "/panel/admin/profesores");
    }
  }
  await createSession(user.id, (await headers()).get("user-agent"));
  redirect(role === "TEACHER" ? "/panel/profesor/perfil" : "/panel/alumno");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
