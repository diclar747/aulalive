import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";
import { GoogleSignIn, OrDivider } from "@/components/google-sign-in";
import { googleEnabled } from "@/lib/google";
import { activeSubjects } from "@/lib/teacher-subjects";

// Dinámica: los botones de Google dependen de variables del servidor (GOOGLE_CLIENT_ID) leídas al pedir la página
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trabajá como profesor o profesional online",
  description: "Dá clases o consultas online desde tu casa y cobrá en guaraníes. Profesores, psicólogos, abogados y asesores: registrate gratis en AulaLive, publicá tus horarios y recibí personas de todo el Paraguay.",
  keywords: ["trabajar como profesor online","dar clases online Paraguay","ganar dinero enseñando","psicólogo online trabajo","abogado consultas online","consultor independiente Paraguay","enseñar online desde casa"],
  alternates: { canonical: "/registro-profesor" },
  openGraph: { ...OG_BASE, url: "/registro-profesor", title: "Trabajá como profesor o profesional online · AulaLive", description: "Dá clases o consultas online desde tu casa y cobrá en guaraníes. Registrate gratis en AulaLive y recibí personas de todo el Paraguay." },
};

export default async function Page() {
  const subjects = await activeSubjects();
  return (
    <AuthFrame
      teacher
      title="Enseñá o atendé consultas en AulaLive"
      subtitle="Profesores, psicólogos, abogados y asesores: creá tu cuenta, elegí tu área, cargá tus horarios y precios. Nuestro equipo revisa tu perfil y lo publica."
    >
      {googleEnabled() && (
        <>
          <GoogleSignIn role="TEACHER" label="Registrarme con Google" terms />
          <p className="mt-2 text-center text-[11px] text-slate-500">Después elegís tus áreas y completás tu perfil.</p>
          <OrDivider text="o completá tus datos" />
        </>
      )}
      <RegisterForm role="TEACHER" subjects={subjects} />
    </AuthFrame>
  );
}
