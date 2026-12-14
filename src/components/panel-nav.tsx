"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions/auth";
import {
  Home, CalendarDays, BookOpen, CreditCard, User, LifeBuoy, Wallet, Users, GraduationCap, Banknote, Settings, ScrollText,
  BarChart3, Layers, Video, Search, Heart, ClipboardList, LayoutGrid, LogOut, X, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  home: Home, calendar: CalendarDays, book: BookOpen, card: CreditCard, user: User, help: LifeBuoy, wallet: Wallet,
  users: Users, teacher: GraduationCap, bank: Banknote, settings: Settings, log: ScrollText, chart: BarChart3,
  layers: Layers, video: Video, search: Search, heart: Heart, list: ClipboardList,
};

export type NavItem = { href: string; label: string; icon: string; exact?: boolean; short?: string };

function isActive(path: string, it: NavItem) {
  return it.exact ? path === it.href : path === it.href || path.startsWith(it.href + "/");
}

export function PanelNav({ items, collapsed = false }: { items: NavItem[]; collapsed?: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((it) => {
        const active = isActive(path, it);
        const I = ICONS[it.icon] ?? Home;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-label={collapsed ? it.label : undefined}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-xl py-2.5 text-sm font-medium transition ${collapsed ? "justify-center px-0" : "px-3"} ${
              active ? "bg-brand-gradient text-white shadow-lg shadow-brand-900/30" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <I className="h-[18px] w-[18px] shrink-0" />
            {collapsed ? <NavTip>{it.label}</NavTip> : it.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Etiqueta flotante que aparece al pasar el mouse sobre un ícono del menú minimizado. */
export function NavTip({ children }: { children: ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg bg-navy-950 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl ring-1 ring-white/10 transition group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

/** Barra de pestañas fija abajo, solo en teléfonos (como una app): 4 secciones + "Más". */
export function MobileTabBar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const main = items.slice(0, 4);
  const more = items.slice(4);
  const moreActive = more.some((it) => isActive(path, it));
  const tab = "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition";
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Más opciones">
          <button className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" aria-label="Cerrar" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 shadow-2xl animate-[rise_.25s_ease-out]">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="font-bold text-navy-900">Más opciones</p>
              <button className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <nav className="grid grid-cols-3 gap-2">
              {more.map((it) => {
                const I = ICONS[it.icon] ?? Home;
                const active = isActive(path, it);
                return (
                  <Link key={it.href} href={it.href} onClick={() => setOpen(false)} className={`flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center text-xs font-semibold ${active ? "bg-brand-50 text-brand-700" : "bg-slate-50 text-slate-700"}`}>
                    <I className="h-5 w-5" />
                    {it.label}
                  </Link>
                );
              })}
              <form action={logoutAction} className="contents">
                <button className="flex flex-col items-center gap-1.5 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                  <LogOut className="h-5 w-5" /> Cerrar sesión
                </button>
              </form>
            </nav>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 px-2 pb-[calc(env(safe-area-inset-bottom)+0.35rem)] pt-1.5 backdrop-blur lg:hidden print:hidden" aria-label="Navegación principal">
        <div className="mx-auto flex max-w-lg gap-1">
          {main.map((it) => {
            const I = ICONS[it.icon] ?? Home;
            const active = isActive(path, it);
            return (
              <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className={`${tab} ${active ? "text-brand-700" : "text-slate-500"}`}>
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${active ? "bg-brand-100" : ""}`}><I className="h-5 w-5" /></span>
                <span className="w-full truncate text-center">{it.short ?? it.label}</span>
              </Link>
            );
          })}
          {more.length > 0 && (
            <button type="button" onClick={() => setOpen(true)} className={`${tab} ${moreActive ? "text-brand-700" : "text-slate-500"}`} aria-haspopup="dialog">
              <span className={`flex h-7 w-12 items-center justify-center rounded-full ${moreActive ? "bg-brand-100" : ""}`}><LayoutGrid className="h-5 w-5" /></span>
              <span>Más</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
