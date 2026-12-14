import { WHATSAPP_DISPLAY, whatsappLink } from "./whatsapp-button";
import Link from "next/link";
import { Logo } from "./ui";
import { db } from "@/lib/db";
import { areaWords } from "@/lib/areas";

function Social({ label, d }: { label: string; d: string }) {
  return (
    <a href="#" aria-label={label} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-coral-500 hover:text-ink">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d={d} /></svg>
    </a>
  );
}

export async function SiteFooter() {
  const subjects = await db.subject.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, category: true } }).catch(() => []);
  return (
    <footer className="mt-auto bg-navy-950 text-white">
      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo dark />
          <p className="mt-3 text-sm font-medium text-brand-200">Educa · Aprende · Crece</p>
          <p className="mt-4 max-w-xs text-sm text-brand-200">
            La plataforma paraguaya de clases en vivo con profesores verificados. Pagos seguros con tarjeta y QR.
          </p>
        </div>
        <div>
          <p className="text-sm font-bold text-white">Enlaces</p>
          <ul className="mt-3 space-y-2 text-sm text-brand-200">
            <li><Link href="/" className="hover:text-white">Inicio</Link></li>
            <li><Link href="/materias" className="hover:text-white">Cursos</Link></li>
            <li><Link href="/profesores" className="hover:text-white">Profesores</Link></li>
            <li><Link href="/clases-grupales" className="hover:text-white">Clases grupales</Link></li>
            <li><Link href="/registro-profesor" className="hover:text-white">Enseñá en AulaLive</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-bold text-white">Soporte</p>
          <ul className="mt-3 space-y-2 text-sm text-brand-200">
            <li><Link href="/como-funciona" className="hover:text-white">Cómo funciona</Link></li>
            <li><Link href="/preguntas-frecuentes" className="hover:text-white">Preguntas frecuentes</Link></li>
            <li><Link href="/politicas" className="hover:text-white">Políticas del servicio</Link></li>
            <li><Link href="/terminos" className="hover:text-white">Términos y condiciones</Link></li>
            <li><Link href="/privacidad" className="hover:text-white">Política de privacidad</Link></li>
            <li><Link href="/contacto" className="hover:text-white">Contacto</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-bold text-white">Seguinos</p>
          <div className="mt-3 flex gap-2">
            <Social label="Facebook" d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8Z" />
            <Social label="Instagram" d="M12 7.3A4.7 4.7 0 1 0 12 16.7 4.7 4.7 0 0 0 12 7.3Zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0ZM16.5 2h-9A5.5 5.5 0 0 0 2 7.5v9A5.5 5.5 0 0 0 7.5 22h9a5.5 5.5 0 0 0 5.5-5.5v-9A5.5 5.5 0 0 0 16.5 2Zm3.7 14.5a3.7 3.7 0 0 1-3.7 3.7h-9a3.7 3.7 0 0 1-3.7-3.7v-9a3.7 3.7 0 0 1 3.7-3.7h9a3.7 3.7 0 0 1 3.7 3.7v9Z" />
            <Social label="YouTube" d="M22 8.2s-.2-1.5-.8-2.1c-.8-.8-1.7-.8-2.1-.9C16.2 5 12 5 12 5s-4.2 0-7.1.2c-.4.1-1.3.1-2.1.9-.6.6-.8 2.1-.8 2.1S2 9.9 2 11.7v1.6c0 1.7.2 3.4.2 3.4s.2 1.5.8 2.1c.8.8 1.9.8 2.4.9 1.7.2 6.6.2 6.6.2s4.2 0 7.1-.2c.4-.1 1.3-.1 2.1-.9.6-.6.8-2.1.8-2.1s.2-1.7.2-3.4v-1.6c0-1.8-.2-3.5-.2-3.5ZM10 15V9l5.2 3L10 15Z" />
            <Social label="TikTok" d="M16.6 5.8A4.5 4.5 0 0 1 15.5 3h-3.3v12.6a2.6 2.6 0 1 1-1.8-2.5V9.7a6 6 0 1 0 5.1 5.9V9.3a7.7 7.7 0 0 0 4.5 1.4V7.4a4.5 4.5 0 0 1-3.4-1.6Z" />
          </div>
          <p className="mt-5 text-sm text-brand-200">soporte@aulalive.com.py</p>
          <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm text-brand-200 hover:text-white">WhatsApp {WHATSAPP_DISPLAY}</a>
        </div>
      </div>
      {subjects.length > 0 && (
        <div className="border-t border-white/10">
          <nav aria-label="Clases online por materia" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <p className="text-sm font-bold text-white">Clases y consultas online en Paraguay</p>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-brand-200">
              {subjects.map((s) => (
                <li key={s.slug}><Link href={`/materias/${s.slug}`} className="hover:text-white">{areaWords(s.category).Plural} de {s.name}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      )}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-brand-200 sm:px-6">
          <span>© {new Date().getFullYear()} AulaLive. Todos los derechos reservados. | Hecho en Paraguay</span>
          <span className="font-semibold text-coral-300">Aprender nunca fue tan fácil</span>
        </div>
      </div>
    </footer>
  );
}
