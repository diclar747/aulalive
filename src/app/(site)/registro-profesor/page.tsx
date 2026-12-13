import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";
import { activeSubjects } from "@/lib/teacher-subjects";

export const metadata: Metadata = {
  title: "Trabajá como profesor online",
  description: "Dá clases particulares online desde tu casa y cobrá en guaraníes. Registrate gratis como profesor en AulaLive, publicá tus materias y horarios, y recibí alumnos de todo el Paraguay.",
  keywords: ["trabajar como profesor online","dar clases online Paraguay","ganar dinero enseñando","empleo profesor particular","profesor freelance Paraguay","enseñar online desde casa"],
  alternates: { canonical: "/registro-profesor" },
  openGraph: { ...OG_BASE, url: "/registro-profesor", title: "Trabajá como profesor online · AulaLive", description: "Dá clases particulares online desde tu casa y cobrá en guaraníes. Registrate gratis como profesor en AulaLive, publicá tus materias y horarios, y recibí alumnos de todo el Paraguay." },
};

export default async function Page() {
  const subjects = await activeSubjects();
  return (
    <AuthFrame teacher title="Enseñá en AulaLive" subtitle="Creá tu cuenta, elegí lo que enseñás, cargá tus horarios y precios. Nuestro equipo revisa tu perfil y lo publica.">
      <RegisterForm role="TEACHER" subjects={subjects} />
    </AuthFrame>
  );
}
