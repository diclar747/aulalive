import type { Metadata } from "next";
import { AuthFrame, LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Ingresar", description: "Ingresá a tu cuenta de AulaLive para ver tus clases, reservas y pagos.", alternates: { canonical: "/login" }, robots: { index: false, follow: true } };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return (
    <AuthFrame title="Hola de nuevo" subtitle="Ingresá a tu cuenta de AulaLive">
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
