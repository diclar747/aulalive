import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

const lastTest = new Map<string, number>();

/** Envía una notificación de prueba a los dispositivos del usuario (máximo una cada 10 segundos). */
export async function POST() {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const now = Date.now();
  if (now - (lastTest.get(user.id) ?? 0) < 10_000) return Response.json({ error: "Esperá unos segundos" }, { status: 429 });
  lastTest.set(user.id, now);
  const devices = await db.pushSubscription.count({ where: { userId: user.id } });
  const delivered = await sendPushToUser(user.id, {
    title: "¡Notificaciones activadas! 🔔",
    body: "Así te vamos a avisar de tus clases, pagos y novedades de AulaLive.",
    url: "/panel/notificaciones",
    tag: "aulalive-test",
    urgent: true,
  });
  return Response.json({ ok: delivered > 0, devices, delivered });
}
