import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { homeFor, requireUser } from "@/lib/auth";
import { classroomAccess } from "@/lib/classroom";
import { Classroom } from "@/components/classroom/classroom";
import { LogoMark } from "@/components/ui";

export const metadata: Metadata = { title: "Aula virtual", robots: { index: false, follow: false } };

export default async function ClassroomPage(props: PageProps<"/aula/[bookingId]">) {
  const { bookingId } = await props.params;
  const user = await requireUser();
  const access = await classroomAccess(bookingId, user);
  const back = user.role === "TEACHER" ? "/panel/profesor/clases" : user.role === "STUDENT" ? "/panel/alumno/clases" : homeFor(user.role);
  if (!access.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950 p-6">
        <div className="card max-w-md p-8 text-center">
          <LogoMark className="mx-auto h-10 w-10" />
          <Lock className="mx-auto mt-4 h-10 w-10 text-brand-600" />
          <h1 className="mt-3 text-xl font-bold text-navy-900">No podés ingresar a esta aula</h1>
          <p className="mt-2 text-sm text-slate-500">{access.reason}</p>
          <Link href={back} className="btn btn-primary mt-6">Volver</Link>
        </div>
      </div>
    );
  }
  const b = access.booking;
  return (
    <Classroom
      bookingId={b.id}
      me={{ id: user.id, name: user.name, role: access.role }}
      title={b.title}
      teacherName={b.teacher.user.name}
      startAt={b.startAt.toISOString()}
      endAt={b.endAt.toISOString()}
      backHref={back}
    />
  );
}
