"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, CalendarDays, BookOpen, CreditCard, User, LifeBuoy, Wallet, Users, GraduationCap, Banknote, Settings, ScrollText,
  BarChart3, Layers, Video, Search, Heart, ClipboardList, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  home: Home, calendar: CalendarDays, book: BookOpen, card: CreditCard, user: User, help: LifeBuoy, wallet: Wallet,
  users: Users, teacher: GraduationCap, bank: Banknote, settings: Settings, log: ScrollText, chart: BarChart3,
  layers: Layers, video: Video, search: Search, heart: Heart, list: ClipboardList,
};

export type NavItem = { href: string; label: string; icon: string; exact?: boolean };

export function PanelNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((it) => {
        const active = it.exact ? path === it.href : path === it.href || path.startsWith(it.href + "/");
        const I = ICONS[it.icon] ?? Home;
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active ? "bg-brand-gradient text-white shadow-lg shadow-brand-900/30" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <I className="h-4.5 w-4.5" />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
