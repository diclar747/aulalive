import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { sendPushToUser } from "./push";

type Tx = Prisma.TransactionClient;

export async function audit(
  actorId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  data?: Prisma.InputJsonValue,
  tx: Tx = db,
) {
  await tx.auditLog.create({ data: { actorId, action, entity, entityId: entityId ?? null, data } });
}

type NotifyOptions = { urgent?: boolean; tag?: string };

/**
 * Notificación dentro del sistema + notificación push a los dispositivos del usuario.
 * Si se llama dentro de una transacción, el push sale recién cuando la transacción quedó
 * confirmada (se verifica que la notificación exista), así nunca avisa algo que se deshizo.
 */
export async function notify(userId: string, title: string, body = "", link?: string, tx: Tx = db, opts: NotifyOptions = {}) {
  const n = await tx.notification.create({ data: { userId, title, body, link } });
  const msg = { title, body, url: link || "/panel/notificaciones", tag: opts.tag ?? n.id, urgent: opts.urgent };
  const send = () => sendPushToUser(userId, msg).catch((e) => console.warn("[push] error al enviar:", (e as Error).message));
  if (tx === db) {
    void send();
    return;
  }
  const waitForCommit = (attempt: number) =>
    setTimeout(async () => {
      const committed = await db.notification.findUnique({ where: { id: n.id }, select: { id: true } }).catch(() => null);
      if (committed) void send();
      else if (attempt < 3) waitForCommit(attempt + 1);
    }, attempt * 1500);
  waitForCommit(1);
}
