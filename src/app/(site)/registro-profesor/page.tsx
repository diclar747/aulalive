import type { Metadata } from "next";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";
import { activeSubjects } from "@/lib/teacher-subjects";

export const metadata: Metadata = { title: "Registro de profesor" };

export default async function Page() {
  const subjects = await activeSubjects();
  return (
    <AuthFrame teacher title="Enseñá en AulaLive" subtitle="Creá tu cuenta, elegí lo que enseñás, cargá tus horarios y precios. Nuestro equipo revisa tu perfil y lo publica.">
      <RegisterForm role="TEACHER" subjects={subjects} />
    </AuthFrame>
  );
}
