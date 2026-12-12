import Link from "next/link";
import type { ReactNode } from "react";
import type { Prisma, Role } from "@prisma/client";
import { Ban, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser, ROLE_LABEL } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { changeUserRoleAction, setUserStatusAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, Badge, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Usuarios · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const ROLES: Role[] = ["SUPER_ADMIN", "FINANCE", "MODERATOR", "TEACHER", "STUDENT"];
const ROLE_TONE: Record<Role, "violet" | "blue" | "green" | "amber" | "gray"> = {
  SUPER_ADMIN: "violet",
  FINANCE: "green",
  MODERATOR: "blue",
  TEACHER: "amber",
  STUDENT: "gray",
};

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active ? "bg-brand-gradient text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"}`}
    >
      {children}
    </Link>
  );
}

export default async function UsersAdminPage({ searchParams }: { searchParams: SP }) {
  const me = await requireUser(ADMIN_ROLES);
  const manage = can.manageUsers(me.role);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const rolRaw = typeof sp.rol === "string" ? sp.rol : "";
  const rol = (ROLES as string[]).includes(rolRaw) ? (rolRaw as Role) : null;

  const where: Prisma.UserWhereInput = {
    ...(rol ? { role: rol } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        }
      : {}),
  };

  const [users, total, byRole] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, name: true, avatarUrl: true, email: true, phone: true, role: true, status: true, createdAt: true,
        _count: { select: { sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } } } },
      },
    }),
    db.user.count({ where }),
    db.user.groupBy({ by: ["role"], _count: true }),
  ]);
  const roleCount = (r: Role) => byRole.find((x) => x.role === r)?._count ?? 0;
  const qs = (r: Role | null) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (r) p.set("rol", r);
    const s = p.toString();
    return `/panel/admin/usuarios${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Usuarios" subtitle="Cuentas de alumnos, profesores y equipo interno" />
      {!manage && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Modo solo lectura: solo un Super Admin puede cambiar roles o suspender cuentas.</p>
      )}

      <div className="card mb-5 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="q">Buscar</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input id="q" name="q" defaultValue={q} placeholder="Nombre, correo o teléfono" className="input pl-9" />
            </div>
          </div>
          <div className="w-48">
            <label className="label" htmlFor="rol">Rol</label>
            <select id="rol" name="rol" defaultValue={rol ?? ""} className="input">
              <option value="">Todos los roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <button className="btn btn-primary">Filtrar</button>
          {(q || rol) && <Link href="/panel/admin/usuarios" className="btn btn-ghost">Limpiar</Link>}
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          <Chip href={qs(null)} active={!rol}>Todos</Chip>
          {ROLES.map((r) => (
            <Chip key={r} href={qs(r)} active={rol === r}>{ROLE_LABEL[r]} ({roleCount(r)})</Chip>
          ))}
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyState title="No se encontraron usuarios" text="Probá con otra búsqueda o rol." />
      ) : (
        <section className="card">
          <div className="flex items-center justify-between px-5 pt-4 text-xs text-slate-500">
            <span>{total > users.length ? `Mostrando ${users.length} de ${total}` : `${total} usuario${total === 1 ? "" : "s"}`}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="table min-w-[900px]">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Sesiones</th>
                  <th>Alta</th>
                  {manage && <th className="text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const self = u.id === me.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar name={u.name} src={u.avatarUrl} size={34} />
                          <div>
                            <p className="font-semibold text-navy-900">{u.name}{self && <span className="ml-1 text-xs font-medium text-brand-600">(vos)</span>}</p>
                            {u.phone && <p className="text-xs text-slate-500">{u.phone}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="text-slate-600">{u.email}</td>
                      <td><Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge></td>
                      <td><StatusBadge status={u.status} /></td>
                      <td className="text-slate-600">{u._count.sessions}</td>
                      <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(u.createdAt)}</td>
                      {manage && (
                        <td>
                          {self ? (
                            <p className="flex items-center justify-end gap-1 text-xs text-slate-400"><ShieldCheck className="h-3.5 w-3.5" />Tu cuenta</p>
                          ) : (
                            <div className="flex flex-wrap items-start justify-end gap-2">
                              <ActionForm action={changeUserRoleAction} className="flex items-center gap-1.5">
                                <input type="hidden" name="userId" value={u.id} />
                                <select name="role" defaultValue={u.role} className="input !w-36 !py-1.5 text-xs" aria-label={`Rol de ${u.name}`}>
                                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                                </select>
                                <SubmitButton className="btn btn-outline btn-sm" pendingText="…">Cambiar</SubmitButton>
                              </ActionForm>
                              <ActionForm action={setUserStatusAction}>
                                <input type="hidden" name="userId" value={u.id} />
                                {u.status === "ACTIVE" ? (
                                  <>
                                    <input type="hidden" name="status" value="SUSPENDED" />
                                    <SubmitButton className="btn btn-danger btn-sm"><Ban className="h-4 w-4" />Suspender</SubmitButton>
                                  </>
                                ) : (
                                  <>
                                    <input type="hidden" name="status" value="ACTIVE" />
                                    <SubmitButton className="btn btn-success btn-sm"><RotateCcw className="h-4 w-4" />Reactivar</SubmitButton>
                                  </>
                                )}
                              </ActionForm>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {manage && (
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Suspender una cuenta revoca todas sus sesiones activas de inmediato. Cada cambio queda registrado en la auditoría.
            </p>
          )}
        </section>
      )}
    </>
  );
}
