import Link from "next/link";
import { BookOpen, GraduationCap } from "lucide-react";

/** Logo oficial de Google ("G" de cuatro colores), como piden sus pautas para el botón de ingreso. */
function GoogleLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

const ROLE_OPTIONS = [
  { value: "STUDENT", label: "Soy alumno", hint: "Quiero aprender", Icon: BookOpen },
  { value: "TEACHER", label: "Soy profesor", hint: "Quiero enseñar", Icon: GraduationCap },
] as const;

/**
 * Botón "Continuar con Google". Es un formulario GET: funciona sin JavaScript.
 * - `role` fijo (páginas de registro) o `chooseRole` para que la persona elija si entra como alumno o profesor.
 * El rol solo se usa si la cuenta es nueva; quien ya tiene cuenta entra con la suya.
 */
export function GoogleSignIn({
  role,
  chooseRole = false,
  next,
  label = "Continuar con Google",
  terms = false,
}: {
  role?: "STUDENT" | "TEACHER";
  chooseRole?: boolean;
  next?: string;
  label?: string;
  terms?: boolean;
}) {
  return (
    <form action="/api/v1/auth/google" method="get" className="space-y-3">
      {next && <input type="hidden" name="next" value={next} />}
      {chooseRole ? (
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-slate-500">¿Cómo querés entrar?</legend>
          <div className="grid grid-cols-2 gap-2">
            {ROLE_OPTIONS.map(({ value, label: l, hint, Icon }) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 transition sm:gap-2.5 sm:p-3 hover:border-brand-300 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-600 has-focus-visible:ring-2 has-focus-visible:ring-brand-300"
              >
                <input type="radio" name="role" value={value} defaultChecked={value === (role ?? "STUDENT")} className="sr-only" />
                <Icon className="h-4 w-4 shrink-0 text-brand-600 sm:h-5 sm:w-5" aria-hidden />
                <span className="min-w-0">
                  <span className="block whitespace-nowrap text-[13px] font-bold text-navy-900 sm:text-sm">{l}</span>
                  <span className="block text-[11px] leading-tight text-slate-500">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="role" value={role ?? "STUDENT"} />
      )}
      <button
        type="submit"
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 active:scale-[.99]"
      >
        <GoogleLogo className="h-5 w-5" />
        {label}
      </button>
      {terms && (
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Al continuar con Google aceptás los <Link href="/terminos" className="font-semibold text-brand-600">términos</Link>, las{" "}
          <Link href="/politicas" className="font-semibold text-brand-600">políticas del servicio</Link> y la{" "}
          <Link href="/privacidad" className="font-semibold text-brand-600">política de privacidad</Link>.
        </p>
      )}
    </form>
  );
}

export function OrDivider({ text = "o con tu correo" }: { text?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs font-medium text-slate-400" role="separator">
      <span className="h-px flex-1 bg-slate-200" />
      {text}
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}

export const GOOGLE_ERRORS: Record<string, string> = {
  cancelado: "Cancelaste el ingreso con Google. Podés intentarlo de nuevo cuando quieras.",
  vencido: "El ingreso con Google tardó demasiado o se abrió en otra pestaña. Intentá de nuevo.",
  correo: "Tu correo de Google no está verificado. Verificalo en Google o registrate con tu correo y contraseña.",
  suspendida: "Tu cuenta está suspendida. Contactá a soporte.",
  config: "El ingreso con Google todavía no está disponible. Ingresá con tu correo y contraseña.",
  fallo: "No pudimos completar el ingreso con Google. Intentá de nuevo en unos segundos.",
};
