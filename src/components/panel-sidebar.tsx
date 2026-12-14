"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, Logo, LogoMark } from "./ui";
import { NavTip, PanelNav, type NavItem } from "./panel-nav";

export const SIDEBAR_COOKIE = "aulalive_sidebar";

/**
 * Menú lateral del panel (escritorio). Se puede minimizar a una columna de íconos;
 * la preferencia queda guardada en una cookie para que no "salte" al recargar.
 */
export function PanelSidebar({
  name, avatarUrl, roleLabel, nav, initialCollapsed,
}: { name: string; avatarUrl: string | null; roleLabel: string; nav: NavItem[]; initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Expandir menú" : "Minimizar menú";

  return (
    <aside
      className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col bg-navy-900 py-5 transition-[width] duration-300 ease-out lg:flex ${
        collapsed ? "w-[84px] px-3" : "w-64 px-4"
      }`}
      data-collapsed={collapsed || undefined}
    >
      {/* Logo + botón para minimizar */}
      <div className={`flex items-center ${collapsed ? "flex-col gap-3" : "justify-between gap-2"}`}>
        {collapsed ? (
          <Link href="/" aria-label="AulaLive inicio" className="rounded-xl"><LogoMark /></Link>
        ) : (
          <Logo dark className="px-2" />
        )}
        <button
          type="button"
          onClick={toggle}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
          className="group relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white"
        >
          <ToggleIcon className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Usuario */}
      <div className={`flex flex-col items-center text-center ${collapsed ? "mt-6" : "mt-7"}`}>
        <Avatar name={name} src={avatarUrl} size={collapsed ? 44 : 64} className="ring-4 ring-white/10 transition-all" />
        {!collapsed && (
          <>
            <p className="mt-3 max-w-full truncate text-sm font-semibold text-white">{name}</p>
            <p className="text-xs text-slate-400">{roleLabel}</p>
          </>
        )}
      </div>

      <div className={`mt-6 flex-1 ${collapsed ? "overflow-visible" : "overflow-y-auto"}`}>
        <PanelNav items={nav} collapsed={collapsed} />
      </div>

      <form action={logoutAction}>
        <button
          aria-label="Cerrar sesión"
          className={`group relative flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-white ${
            collapsed ? "justify-center px-0" : "px-3"
          }`}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {collapsed ? <NavTip>Cerrar sesión</NavTip> : "Cerrar sesión"}
        </button>
      </form>
    </aside>
  );
}
