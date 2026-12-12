import { getUser, ADMIN_ROLES } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_: Request, ctx: RouteContext<"/api/v1/payments/[id]">) {
  const user = await getUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await ctx.params;
  const order = await db.paymentOrder.findUnique({ where: { id }, include: { booking: { select: { id: true, status: true } } } });
  if (!order || (order.studentId !== user.id && !ADMIN_ROLES.includes(user.role))) return Response.json({ error: "No encontrado" }, { status: 404 });
  return Response.json({ id: order.id, status: order.status, amount: order.amount, bookingId: order.booking.id, bookingStatus: order.booking.status });
}
