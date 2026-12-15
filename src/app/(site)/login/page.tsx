import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { AuthFrame, LoginForm } from "@/components/auth-forms";
import { GOOGLE_ERRORS, GoogleSignIn, OrDivider } from "@/components/google-sign-in";
import { googleEnabled } from "@/lib/google";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Ingresar", description: "Ingresá a tu cuenta de AulaLive para ver tus clases, reservas y pagos.", alternates: { canonical: "/login" }, robots: { index: false, follow: true } };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const googleError = typeof sp.google === "string" ? GOOGLE_ERRORS[sp.google] : undefined;
  return (
    <AuthFrame title="Hola de nuevo" subtitle="Ingresá a tu cuenta de AulaLive">
      {googleError && (
        <p role="alert" className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-100">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {googleError}
        </p>
      )}
      {googleEnabled() && (
        <>
          <GoogleSignIn chooseRole next={safeNext(next) ?? undefined} />
          <p className="mt-2 text-center text-[11px] text-slate-500">Si ya tenés cuenta entrás directo; el tipo de cuenta solo se usa la primera vez.</p>
          <OrDivider />
        </>
      )}
      <LoginForm next={next} />
      {process.env.NODE_ENV !== "production" && (
        <div className="mt-6 rounded-xl bg-surface p-3 text-xs text-slate-500">
          <p className="font-semibold text-slate-700">Cuentas de prueba (contraseña: AulaLive2026!)</p>
          <p className="mt-1">Alumno: maria@demo.com.py · Profesor: carlos@demo.com.py</p>
          <p>Admin: admin@aulalive.com.py · Finanzas: finanzas@aulalive.com.py</p>
        </div>
      )}
    </AuthFrame>
  );
}
