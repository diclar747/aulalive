import type { Metadata } from "next";
import { AuthFrame, RegisterForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Registro de alumno" };

export default function Page() {
  return (
    <AuthFrame title="Creá tu cuenta gratis" subtitle="Empezá a aprender en vivo con los mejores profesores">
      <RegisterForm role="STUDENT" />
    </AuthFrame>
  );
}
