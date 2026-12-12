import type { Prisma } from "@prisma/client";
import { db } from "./db";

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

export async function notify(userId: string, title: string, body = "", link?: string, tx: Tx = db) {
  await tx.notification.create({ data: { userId, title, body, link } });
}
