import Link from "next/link";
import { revalidatePath } from "next/cache";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, requireUser } from "@/lib/auth";
import { ADMIN_NAV, PanelShell, STUDENT_NAV, TEACHER_NAV } from "@/components/panel-shell";
import { EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { PushSettings } from "@/components/push-settings";
import { vapidPublicKey } from "@/lib/push";

async function markAllRead() {
  "use server";
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/panel", "layout");
}

export default async function NotificationsPage() {
  const user = await requireUser();
  const nav = user.role === "TEACHER" ? TEACHER_NAV : user.role === "STUDENT" ? STUDENT_NAV : ADMIN_ROLES.includes(user.role) ? ADMIN_NAV : [];
  const [items, publicKey] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    vapidPublicKey().catch(() => null),
  ]);
  return (
    <PanelShell user={user} nav={nav}>
      <PageHeader
        title="Notificaciones"
        subtitle="Avisos de reservas, pagos, clases y retiros"
        actions={<form action={markAllRead}><button className="btn btn-outline btn-sm">Marcar todo como leído</button></form>}
      />
      {publicKey && <PushSettings publicKey={publicKey} />}
      <div className="card divide-y divide-slate-100">
        {items.length === 0 && <div className="p-6"><EmptyState title="Sin notificaciones" /></div>}
        {items.map((n) => (
          <div key={n.id} className={`flex items-start gap-3 p-4 ${n.readAt ? "" : "bg-brand-50/50"}`}>
            <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-600"><Bell className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-navy-900">{n.title}</p>
              {n.body && <p className="text-sm text-slate-600">{n.body}</p>}
              <p className="mt-1 text-xs text-slate-400">{fmtDateTime(n.createdAt)}</p>
            </div>
            {n.link && <Link href={n.link} className="btn btn-ghost btn-sm">Ver</Link>}
          </div>
        ))}
      </div>
    </PanelShell>
  );
}
