import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDateTime, gs } from "@/lib/format";
import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { CreditCard, QrCode, Receipt } from "lucide-react";

export default async function StudentPayments() {
  const user = await requireUser(["STUDENT"]);
  const orders = await db.paymentOrder.findMany({
    where: { studentId: user.id },
    include: { booking: { include: { teacher: { include: { user: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const paid = orders.filter((o) => o.status === "PAID");
  const refunded = orders.filter((o) => o.status === "REFUNDED");
  return (
    <div>
      <PageHeader title="Pagos" subtitle="Historial de pagos, recibos y reembolsos" />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total pagado" value={gs(paid.reduce((a, o) => a + o.amount, 0))} icon={<Receipt className="h-5 w-5" />} />
        <StatCard label="Pagos realizados" value={paid.length} icon={<CreditCard className="h-5 w-5" />} tone="blue" />
        <StatCard label="Reembolsos" value={gs(refunded.reduce((a, o) => a + o.amount, 0))} icon={<QrCode className="h-5 w-5" />} tone="amber" />
      </div>
      <div className="card overflow-x-auto">
        {orders.length === 0 ? (
          <div className="p-6"><EmptyState title="Sin pagos todavía" /></div>
        ) : (
          <table className="table">
            <thead><tr><th>Fecha</th><th>Clase</th><th>Profesor</th><th>Método</th><th>Importe</th><th>Estado</th><th>Referencia</th><th></th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(o.paidAt ?? o.createdAt)}</td>
                  <td className="font-medium text-navy-900">{o.booking.title}</td>
                  <td>{o.booking.teacher.user.name}</td>
                  <td>{o.method === "QR" ? "QR" : o.method === "CARD" ? "Tarjeta" : "—"}</td>
                  <td className="font-semibold">{gs(o.amount)}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="font-mono text-xs text-slate-400">{o.providerRef.slice(0, 14)}</td>
                  <td>{o.status === "CREATED" && <Link href={`/checkout/${o.id}`} className="btn btn-outline btn-sm">Pagar</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
