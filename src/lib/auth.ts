import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role, User } from "@prisma/client";
import { db } from "./db";

const COOKIE = "aulalive_session";
const SESSION_DAYS = 7;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET no configurado (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

// Argon2id (parámetros OWASP)
export function hashPassword(pw: string) {
  return hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
}

export async function verifyPassword(hashStr: string, pw: string) {
  try {
    return await verify(hashStr, pw);
  } catch {
    return false;
  }
}

export async function createSession(userId: string, userAgent?: string | null) {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const session = await db.session.create({ data: { userId, expiresAt, userAgent: userAgent ?? null } });
  const token = await new SignJWT({ sid: session.id })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret());
      await db.session.updateMany({ where: { id: String(payload.sid) }, data: { revokedAt: new Date() } });
    } catch {}
  }
  jar.delete(COOKIE);
}

export type SessionUser = Pick<User, "id" | "name" | "email" | "role" | "status" | "avatarUrl">;

/** Usuario actual (validado contra la tabla de sesiones: vencimiento y revocación). */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const session = await db.session.findUnique({
      where: { id: String(payload.sid) },
      include: { user: { select: { id: true, name: true, email: true, role: true, status: true, avatarUrl: true } } },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
    if (session.user.status !== "ACTIVE") return null;
    return session.user;
  } catch {
    return null;
  }
});

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export const ADMIN_ROLES: Role[] = ["SUPER_ADMIN", "FINANCE", "MODERATOR"];

/** Permisos finos por rol (validados en backend en cada operación). */
export const can = {
  manageTeachers: (r: Role) => r === "SUPER_ADMIN" || r === "MODERATOR",
  manageFinance: (r: Role) => r === "SUPER_ADMIN" || r === "FINANCE",
  manageUsers: (r: Role) => r === "SUPER_ADMIN",
  manageSettings: (r: Role) => r === "SUPER_ADMIN",
};

export function homeFor(role: Role) {
  if (role === "TEACHER") return "/panel/profesor";
  if (role === "STUDENT") return "/panel/alumno";
  return "/panel/admin";
}

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  FINANCE: "Finanzas",
  MODERATOR: "Moderador",
  TEACHER: "Profesor",
  STUDENT: "Alumno",
};
