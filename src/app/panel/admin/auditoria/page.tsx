import Link from "next/link";
import { ScrollText } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, ROLE_LABEL, requireUser } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Badge, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Auditoría · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const ENTITY_LABEL: Record<string, string> = {
  user: "Usuario",
  teacher: "Profesor",
  booking: "Reserva",
  payment_order: "Orden de pago",
  withdrawal: "Retiro",
  subject: "Materia",
  setting: "Configuración",
  system: "Sistema",
};

function compactJson(v: unknown) {
  if (v === null || v === undefined) return "";
  const s = JSON.stringify(v);
  return s === "{}" ? "" : s;
}

export default async function AuditAdminPage({ searchParams }: { searchParams: SP }) {
  await requireUser(ADMIN_ROLES);
  const sp = await searchParams;
  const entities = (await db.auditLog.groupBy({ by: ["entity"], _count: true, orderBy: { entity: "asc" } }));
  const entidadRaw = typeof sp.entidad === "string" ? sp.entidad : "";
  const entidad = entities.some((e) => e.entity === entidadRaw) ? entidadRaw : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";

  const logs = await db.auditLog.findMany({
    where: {
      ...(entidad ? { entity: entidad } : {}),
      ...(q ? { OR: [{ action: { contains: q, mode: "insensitive" } }, { entityId: q }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { actor: { select: { name: true, avatarUrl: true, email: true, role: true } } },
  });

  return (
    <>
      <PageHeader title="Auditoría" subtitle="Registro inmutable de acciones sensibles · últimos 200 eventos" />

      <div className="card mb-5 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <label className="label" htmlFor="entidad">Entidad</label>
            <select id="entidad" name="entidad" defaultValue={entidad} className="input">
              <option value="">Todas ({entities.reduce((a, e) => a + e._count, 0)})</option>
              {entities.map((e) => (
                <option key={e.entity} value={e.entity}>{ENTITY_LABEL[e.entity] ?? e.entity} ({e._count})</option>
              ))}
            </select>
          </div>
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="q">Acción o ID</label>
            <input id="q" name="q" defaultValue={q} className="input" placeholder="Ej.: withdrawal.paid o un ID exacto" />
          </div>
          <button className="btn btn-primary">Filtrar</button>
          {(entidad || q) && <Link href="/panel/admin/auditoria" className="btn btn-ghost">Limpiar</Link>}
        </form>
      </div>

      {logs.length === 0 ? (
        <EmptyState title="Sin eventos" text="No hay registros de auditoría con este filtro." />
      ) : (
        <section className="card">
          <div className="overflow-x-auto">
            <table className="table min-w-[1000px]">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Actor</th>
                  <th>Acción</th>
                  <th>Entidad</th>
                  <th>ID</th>
                  <th>Datos</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const data = compactJson(l.data);
                  return (
                    <tr key={l.id} className="align-top">
                      <td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(l.createdAt)}</td>
                      <td>
                        {l.actor ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={l.actor.name} src={l.actor.avatarUrl} size={28} />
                            <div>
                              <p className="whitespace-nowrap text-sm font-medium text-navy-900">{l.actor.name}</p>
                              <p className="text-[11px] text-slate-500">{ROLE_LABEL[l.actor.role]}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><ScrollText className="h-4 w-4" />Sistema</span>
                        )}
                      </td>
                      <td><code className="rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">{l.action}</code></td>
                      <td>
                        <Link href={`/panel/admin/auditoria?entidad=${encodeURIComponent(l.entity)}`}>
                          <Badge tone="gray">{ENTITY_LABEL[l.entity] ?? l.entity}</Badge>
                        </Link>
                      </td>
                      <td className="font-mono text-xs text-slate-500">
                        {l.entityId ? (
                          <Link href={`/panel/admin/auditoria?q=${encodeURIComponent(l.entityId)}`} className="hover:text-brand-600" title={l.entityId}>
                            {l.entityId.length > 12 ? `${l.entityId.slice(0, 8)}…` : l.entityId}
                          </Link>
                        ) : "—"}
                      </td>
                      <td className="max-w-[420px]">
                        {data ? (
                          <code className="block max-h-24 overflow-auto break-all rounded-lg bg-slate-50 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-slate-600" title={data}>
                            {data}
                          </code>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
