import { z } from "zod";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidPushEndpoint, vapidPublicKey } from "@/lib/push";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/),
  }),
});

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // pedidos del service worker de algunos navegadores no la envían
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

/** Clave pública VAPID (la usa el service worker para renovar la suscripción). */
export async function GET() {
  return Response.json({ publicKey: await vapidPublicKey() }, { headers: { "Cache-Control": "no-store" } });
}

/** Guarda (o reasigna al usuario actual) la suscripción push de este dispositivo. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Origen no permitido" }, { status: 403 });
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isValidPushEndpoint(parsed.data.endpoint)) {
    return Response.json({ error: "Suscripción inválida" }, { status: 400 });
  }
  const { endpoint, keys } = parsed.data;
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 300);
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent },
    update: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth, userAgent, failures: 0 },
  });
  return Response.json({ ok: true });
}

/** Quita la suscripción de este dispositivo (al desactivar las notificaciones). */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Origen no permitido" }, { status: 403 });
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return Response.json({ error: "Falta el endpoint" }, { status: 400 });
  await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: user.id } });
  return Response.json({ ok: true });
}
