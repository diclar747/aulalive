import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, LogOut } from "lucide-react";
import { db } from "@/lib/db";
import { ROLE_LABEL, type SessionUser } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, Logo } from "./ui";
import { MobileTabBar, PanelNav, type NavItem } from "./panel-nav";
import { WhatsAppButton } from "./whatsapp-button";
import { InstallPrompt } from "./install-prompt";
import { PushPrompt } from "./push-prompt";
import { vapidPublicKey } from "@/lib/push";

export async function PanelShell({ user, nav, children }: { user: SessionUser; nav: NavItem[]; children: ReactNode }) {
  const [unread, publicKey] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    vapidPublicKey().catch(() => null),
  ]);
  const pushRole = user.role === "STUDENT" ? "STUDENT" : user.role === "TEACHER" ? "TEACHER" : "STAFF";
  return (
    <div className="flex min-h-screen bg-surface">
      <WhatsAppButton raised />
      <InstallPrompt raised />
      {publicKey && <PushPrompt publicKey={publicKey} role={pushRole} />}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy-900 px-4 py-5 lg:flex">
        <Logo dark className="px-2" />
        <div className="mt-7 flex flex-col items-center text-center">
          <Avatar name={user.name} src={user.avatarUrl} size={64} className="ring-4 ring-white/10" />
          <p className="mt-3 text-sm font-semibold text-white">{user.name}</p>
          <p className="text-xs text-slate-400">{ROLE_LABEL[user.role]}</p>
        </div>
        <div className="mt-6 flex-1 overflow-y-auto">
          <PanelNav items={nav} />
        </div>
        <form action={logoutAction}>
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-white">
            <LogOut className="h-4.5 w-4.5" /> Cerrar sesión
          </button>
        </form>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200/70 bg-white/80 px-4 py-3 backdrop-blur lg:px-8">
          <div className="lg:hidden"><Logo /></div>
          <div className="hidden text-sm text-slate-500 lg:block">
            Hora de Asunción · {new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", weekday: "long", day: "numeric", month: "long" }).format(new Date())}
          </div>
          <div className="flex items-center gap-3">
            <Link href="/panel/notificaciones" className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Notificaciones">
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
            <Avatar name={user.name} src={user.avatarUrl} size={36} />
            <form action={logoutAction} className="lg:hidden">
              <button className="rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Cerrar sesión"><LogOut className="h-5 w-5" /></button>
            </form>
          </div>
        </header>
        <main className="flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] pt-6 lg:px-8 lg:py-8">{children}</main>
        <MobileTabBar items={nav} />
      </div>
    </div>
  );
}

export const STUDENT_NAV: NavItem[] = [
  { href: "/panel/alumno", label: "Inicio", icon: "home", exact: true },
  { href: "/panel/alumno/clases", label: "Mis clases", icon: "calendar" },
  { href: "/profesores", label: "Buscar profesores", icon: "search", short: "Buscar" },
  { href: "/clases-grupales", label: "Clases grupales", icon: "users", short: "Grupales" },
  { href: "/panel/alumno/pagos", label: "Pagos", icon: "card" },
  { href: "/panel/notificaciones", label: "Notificaciones", icon: "list" },
];

export const TEACHER_NAV: NavItem[] = [
  { href: "/panel/profesor", label: "Inicio", icon: "home", exact: true },
  { href: "/panel/profesor/clases", label: "Mis clases", icon: "video" },
  { href: "/panel/profesor/agenda", label: "Mi agenda", icon: "calendar", short: "Agenda" },
  { href: "/panel/profesor/servicios", label: "Servicios y tarifas", icon: "layers", short: "Precios" },
  { href: "/panel/profesor/billetera", label: "Mis ganancias", icon: "wallet" },
  { href: "/panel/profesor/perfil", label: "Mi perfil", icon: "user" },
  { href: "/panel/notificaciones", label: "Notificaciones", icon: "list" },
];

export const ADMIN_NAV: NavItem[] = [
  { href: "/panel/admin", label: "Dashboard", icon: "chart", exact: true, short: "Inicio" },
  { href: "/panel/admin/usuarios", label: "Usuarios", icon: "users" },
  { href: "/panel/admin/profesores", label: "Profesores", icon: "teacher" },
  { href: "/panel/admin/reservas", label: "Reservas", icon: "calendar" },
  { href: "/panel/admin/pagos", label: "Pagos y libro", icon: "card" },
  { href: "/panel/admin/retiros", label: "Retiros", icon: "bank" },
  { href: "/panel/admin/materias", label: "Materias", icon: "book" },
  { href: "/panel/admin/configuracion", label: "Configuración", icon: "settings" },
  { href: "/panel/admin/auditoria", label: "Auditoría", icon: "log" },
];
