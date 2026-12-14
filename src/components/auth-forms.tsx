import Link from "next/link";
import { ActionForm, SubmitButton } from "./form";
import { loginAction, registerAction } from "@/app/actions/auth";
import Image from "next/image";
import { BadgeCheck, GraduationCap } from "lucide-react";
import { SubjectPicker, type PickerSubject } from "./subject-picker";
import studentPhoto from "@/assets/photos/student-home.jpg";
import teacherPhoto from "@/assets/photos/teacher-board.jpg";

export function AuthFrame({ title, subtitle, children, teacher = false }: { title: string; subtitle: string; children: React.ReactNode; teacher?: boolean }) {
  const points = teacher
    ? ["Recibís el 80% de cada clase", "Vos definís tarifas y horarios", "Retiros a tu cuenta bancaria"]
    : ["Profesores verificados con reseñas", "Pagás con QR, tarjeta o transferencia", "Aula con video, pizarra y chat"];
  return (
    <div className="bg-surface">
      <div className="mx-auto grid grid-cols-1 min-h-[calc(100vh-4rem)] max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:py-14">
        <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-7 ring-1 ring-slate-200/70 sm:p-9">
          <h1 className="text-[1.75rem] font-extrabold tracking-[-0.03em] text-navy-900">{title}</h1>
          <p className="mt-1 text-slate-500">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>
        <div className="relative hidden overflow-hidden rounded-[2rem] bg-navy-900 lg:sticky lg:top-24 lg:block lg:h-[calc(100vh-8rem)] lg:max-h-[52rem] lg:min-h-[32rem] lg:self-start">
          <Image
            src={teacher ? teacherPhoto : studentPhoto}
            alt={teacher ? "Profesor dando clase frente al pizarrón" : ""}
            placeholder="blur"
            sizes="50vw"
            className={`absolute inset-0 h-full w-full object-cover ${teacher ? "object-[22%_center]" : ""}`}
            preload
            loading="eager"
          />
          {teacher && (
            <span className="absolute left-6 top-6 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold text-navy-900 shadow-lg backdrop-blur">
              <span className="h-2 w-2 animate-pulse rounded-full bg-coral-500" /> Clase en vivo
            </span>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950/95 via-navy-950/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-10 text-white">
            <p className="text-3xl font-extrabold leading-tight tracking-[-0.03em]">{teacher ? "Enseñá desde donde estés" : "Tu próxima clase te está esperando"}</p>
            <ul className="mt-5 space-y-2">
              {points.map((x) => <li key={x} className="flex items-center gap-2 text-brand-100"><BadgeCheck className="h-5 w-5 text-coral-400" /> {x}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  return (
    <ActionForm action={loginAction} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label className="label" htmlFor="email">Correo electrónico</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
      </div>
      <SubmitButton className="btn btn-primary w-full py-3" pendingText="Ingresando…">Ingresar</SubmitButton>
      <p className="text-center text-sm text-slate-500">
        ¿No tenés cuenta? <Link href="/registro-alumno" className="font-semibold text-brand-600">Registrate como alumno</Link> o{" "}
        <Link href="/registro-profesor" className="font-semibold text-brand-600">como profesor</Link>
      </p>
    </ActionForm>
  );
}

export function RegisterForm({ role, subjects = [] }: { role: "STUDENT" | "TEACHER"; subjects?: PickerSubject[] }) {
  return (
    <ActionForm action={registerAction} className="space-y-4" keepValues>
      <input type="hidden" name="role" value={role} />
      <div>
        <label className="label" htmlFor="name">Nombre y apellido</label>
        <input id="name" name="name" required autoComplete="name" className="input" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="email">Correo electrónico</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Teléfono (opcional)</label>
          <input id="phone" name="phone" type="tel" placeholder="09xx xxx xxx" autoComplete="tel" className="input" />
        </div>
      </div>
      {role === "TEACHER" && subjects.length > 0 && (
        <div className="rounded-2xl bg-surface p-4">
          <p className="flex items-center gap-2 font-bold text-navy-900">
            <GraduationCap className="h-5 w-5 text-brand-600" /> ¿Qué vas a enseñar o consultar?
          </p>
          <p className="mb-3 mt-0.5 text-xs text-slate-500">
            Elegí una o varias áreas (hasta 10). Si sos psicólogo, abogado o asesor, elegí tu área en “Consultas”: te vamos a pedir tu título y matrícula. Después
            podés cambiarlas desde tu perfil.
          </p>
          <SubjectPicker subjects={subjects} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
        <p className="mt-1 text-xs text-slate-400">Mínimo 8 caracteres, con letras y números.</p>
      </div>
      <label className="flex items-start gap-2 text-xs text-slate-600">
        <input type="checkbox" name="terms" className="mt-0.5 accent-brand-600" />
        <span>Acepto los <Link href="/terminos" className="font-semibold text-brand-600">términos y condiciones</Link>, las <Link href="/politicas" className="font-semibold text-brand-600">políticas del servicio</Link> y la <Link href="/privacidad" className="font-semibold text-brand-600">política de privacidad</Link>.</span>
      </label>
      <SubmitButton className="btn btn-primary w-full py-3" pendingText="Creando cuenta…">
        {role === "TEACHER" ? "Crear cuenta de profesor" : "Crear cuenta"}
      </SubmitButton>
      <p className="text-center text-sm text-slate-500">¿Ya tenés cuenta? <Link href="/login" className="font-semibold text-brand-600">Ingresá</Link></p>
    </ActionForm>
  );
}
