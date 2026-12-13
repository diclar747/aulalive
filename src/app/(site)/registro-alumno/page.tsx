import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";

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
      <RegisterForm role="STUDENT" />
    </AuthFrame>
  );
}
