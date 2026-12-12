import Link from "next/link";
import { getUser, homeFor } from "@/lib/auth";
import { Logo } from "./ui";
import { MobileMenu } from "./mobile-menu";

export const SITE_LINKS = [
  { href: "/", label: "Inicio" },
  { href: "/materias", label: "Cursos" },
  { href: "/profesores", label: "Profesores" },
  { href: "/clases-grupales", label: "Clases grupales" },
  { href: "/como-funciona", label: "Cómo funciona" },
  { href: "/#precios", label: "Precios" },
];

export async function SiteHeader() {
  const user = await getUser();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 text-[0.92rem] font-semibold text-navy-800 lg:flex">
          {SITE_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 transition hover:bg-surface hover:text-brand-600">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <Link href={homeFor(user.role)} className="btn btn-primary">Ir a mi panel</Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">Ingresar</Link>
              <Link href="/registro-alumno" className="btn btn-accent">Empezar gratis</Link>
            </>
          )}
        </div>
        <MobileMenu links={SITE_LINKS} loggedHref={user ? homeFor(user.role) : null} />
      </div>
    </header>
  );
}
