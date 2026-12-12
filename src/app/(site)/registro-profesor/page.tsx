import type { Metadata } from "next";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Registro de profesor" };

export default function Page() {
  return (
    <AuthFrame teacher title="Enseñá en AulaLive" subtitle="Creá tu cuenta, completá tu perfil y nuestro equipo lo revisará para aprobarlo.">
      <RegisterForm role="TEACHER" />
    </AuthFrame>
  );
}
