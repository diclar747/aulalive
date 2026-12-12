import { requireUser } from "@/lib/auth";
import { PanelShell, TEACHER_NAV } from "@/components/panel-shell";

export default async function TeacherLayout({ children }: LayoutProps<"/panel/profesor">) {
  const user = await requireUser(["TEACHER"]);
  return <PanelShell user={user} nav={TEACHER_NAV}>{children}</PanelShell>;
}
