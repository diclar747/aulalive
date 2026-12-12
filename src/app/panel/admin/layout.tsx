import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { ADMIN_NAV, PanelShell } from "@/components/panel-shell";

export default async function AdminLayout({ children }: LayoutProps<"/panel/admin">) {
  const user = await requireUser(ADMIN_ROLES);
  // El libro contable solo se muestra a Finanzas / Super Admin (la página también lo exige en el servidor)
  const nav = ADMIN_NAV.filter((i) => i.href !== "/panel/admin/pagos" || can.manageFinance(user.role));
  return <PanelShell user={user} nav={nav}>{children}</PanelShell>;
}
