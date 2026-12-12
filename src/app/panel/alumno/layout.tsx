import { requireUser } from "@/lib/auth";
import { PanelShell, STUDENT_NAV } from "@/components/panel-shell";

export default async function StudentLayout({ children }: LayoutProps<"/panel/alumno">) {
  const user = await requireUser(["STUDENT"]);
  return <PanelShell user={user} nav={STUDENT_NAV}>{children}</PanelShell>;
}
