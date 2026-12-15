import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";
import { GoogleSignIn, OrDivider } from "@/components/google-sign-in";
import { googleEnabled } from "@/lib/google";

// Dinámica: los botones de Google dependen de variables del servidor (GOOGLE_CLIENT_ID) leídas al pedir la página
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Registro de alumno",
  description: "Creá tu cuenta gratis en AulaLive y tomá clases particulares online en vivo con profesores verificados de Paraguay: matemáticas, inglés, ingreso a la UNA y más.",
  keywords: ["registrarse clases online","crear cuenta alumno","clases particulares online gratis registro"],
  alternates: { canonical: "/registro-alumno" },
  openGraph: { ...OG_BASE, url: "/registro-alumno", title: "Registro de alumno · AulaLive", description: "Creá tu cuenta gratis en AulaLive y tomá clases particulares online en vivo con profesores verificados de Paraguay: matemáticas, inglés, ingreso a la UNA y más." },
};

export default function Page() {
  return (
    <AuthFrame title="Creá tu cuenta gratis" subtitle="Empezá a aprender en vivo con los mejores profesores">
      {googleEnabled() && (
        <>
          <GoogleSignIn role="STUDENT" label="Registrarme con Google" terms />
          <OrDivider text="o completá tus datos" />
        </>
      )}
      <RegisterForm role="STUDENT" />
    </AuthFrame>
  );
}
