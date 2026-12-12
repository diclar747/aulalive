"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";

export function MobileMenu({ links, loggedHref }: { links: { href: string; label: string }[]; loggedHref: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button onClick={() => setOpen(!open)} className="rounded-lg p-2 text-navy-900 hover:bg-slate-100" aria-label="Menú" aria-expanded={open}>
        {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
      </button>
      {open && (
        <div className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white px-4 pb-5 pt-2 shadow-xl">
          <nav className="flex flex-col">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 font-medium text-navy-900 hover:bg-slate-50">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {loggedHref ? (
              <Link href={loggedHref} className="btn btn-primary col-span-2">Ir a mi panel</Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-outline">Ingresar</Link>
                <Link href="/registro-alumno" className="btn btn-primary">Registrarse</Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
