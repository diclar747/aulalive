import { AvatarUpload } from "@/components/avatar-upload";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, ExternalLink, GraduationCap, Landmark, Send, ShieldCheck, UserRound } from "lucide-react";
import type { TeacherStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/form";
import { EmptyState, PageHeader, Stars, StatusBadge } from "@/components/ui";
import { saveBankAccountAction, submitForReviewAction, updateProfileAction, updateTeacherSubjectsAction } from "@/app/actions/teacher";
import { SubjectPicker } from "@/components/subject-picker";
import { activeSubjects } from "@/lib/teacher-subjects";

const BANKS = [
  "Banco Itaú",
  "Banco Continental",
  "Visión Banco",
  "ueno bank",
  "Banco GNB",
  "Banco Familiar",
  "Sudameris",
  "BASA",
  "Banco Nacional de Fomento",
  "Otro",
];

const STATUS_TEXT: Record<TeacherStatus, string> = {
  DRAFT: "Tu perfil está en borrador. Completá los datos, guardá y envialo a revisión.",
  SUBMITTED: "Tu perfil fue enviado y está en la fila de revisión.",
  IN_REVIEW: "Un moderador está revisando tu perfil.",
  APPROVED: "¡Tu perfil está aprobado! Podés publicar servicios y recibir reservas.",
  REJECTED: "Tu perfil fue rechazado. Corregí lo indicado y reenvialo.",
  NEEDS_UPDATE: "El equipo te pidió actualizar tu perfil antes de aprobarlo.",
  SUSPENDED: "Tu cuenta de profesor está suspendida. Contactá a soporte.",
};

export default async function TeacherProfilePage(props: PageProps<"/panel/profesor/perfil">) {
  const welcome = (await props.searchParams).bienvenida === "google";
  const user = await requireUser(["TEACHER"]);
  const [teacher, subjects] = await Promise.all([
    db.teacherProfile.findUnique({ where: { userId: user.id }, include: { bankAccount: true, subjects: { select: { id: true } } } }),
    activeSubjects(),
  ]);
  if (!teacher) return <EmptyState title="Perfil de profesor no encontrado" text="Contactá a soporte." />;
  const bank = teacher.bankAccount;
  const canSubmit = ["DRAFT", "REJECTED", "NEEDS_UPDATE"].includes(teacher.status);

  const checklist = [
    { label: "Titular (mín. 10 caracteres)", ok: teacher.headline.trim().length >= 10 },
    { label: "Biografía (mín. 80 caracteres)", ok: teacher.bio.trim().length >= 80 },
    { label: "Ciudad", ok: !!teacher.city.trim() },
    { label: "Formación", ok: !!teacher.education.trim() },
    { label: "Niveles que enseñás", ok: !!teacher.levels.trim() },
    { label: "Materias que enseñás", ok: teacher.subjects.length > 0 },
    { label: "Cuenta bancaria (para cobrar)", ok: !!bank },
  ];

  return (
    <div>
      {welcome && (
        <div role="status" className="mb-6 rounded-2xl bg-brand-50 p-4 text-sm text-navy-900 ring-1 ring-brand-100">
          <p className="font-bold">¡Bienvenido a AulaLive! Tu cuenta se creó con Google.</p>
          <p className="mt-1 text-slate-600">
            Ya cargamos tus datos de Google. Ahora elegí las áreas que vas a enseñar o consultar, completá tu perfil y envialo a revisión.
          </p>
        </div>
      )}
      <PageHeader
        title="Mi perfil"
        subtitle="Tu información pública como profesor y tus datos de cobro"
        actions={
          <Link href={`/profesor/${teacher.slug}`} target="_blank" className="btn btn-outline btn-sm">
            <ExternalLink className="h-4 w-4" /> Ver perfil público
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Datos del perfil */}
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-navy-900"><UserRound className="h-5 w-5 text-brand-600" /> Datos del perfil</h2>
            <ActionForm action={updateProfileAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="headline">Titular</label>
                <input id="headline" name="headline" className="input" maxLength={120} defaultValue={teacher.headline} placeholder="Ej.: Profesor de Matemáticas · Ing. Civil (UNA)" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="bio">Biografía</label>
                <textarea id="bio" name="bio" rows={5} className="input" maxLength={3000} defaultValue={teacher.bio} placeholder="Contá tu experiencia, tu metodología y qué pueden esperar tus alumnos." />
              </div>
              <div>
                <label className="label" htmlFor="city">Ciudad</label>
                <input id="city" name="city" className="input" maxLength={80} defaultValue={teacher.city} placeholder="Asunción" />
              </div>
              <div>
                <label className="label" htmlFor="languages">Idiomas</label>
                <input id="languages" name="languages" className="input" maxLength={120} defaultValue={teacher.languages} placeholder="Español, Guaraní" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="education">Formación</label>
                <input id="education" name="education" className="input" maxLength={300} defaultValue={teacher.education} placeholder="Título — Universidad" />
              </div>
              <div>
                <label className="label" htmlFor="levels">Niveles que enseñás</label>
                <input id="levels" name="levels" className="input" maxLength={200} defaultValue={teacher.levels} placeholder="Secundaria, Ingreso universitario, Universidad" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="experienceYears">Años de experiencia</label>
                  <input id="experienceYears" name="experienceYears" type="number" min={0} max={60} className="input" defaultValue={teacher.experienceYears} />
                </div>
                <div>
                  <label className="label" htmlFor="minNoticeHours">Anticipación mínima (h)</label>
                  <input id="minNoticeHours" name="minNoticeHours" type="number" min={0} max={168} className="input" defaultValue={teacher.minNoticeHours} />
                </div>
              </div>
              <p className="text-xs text-slate-500 sm:col-span-2">
                La anticipación mínima define cuántas horas antes de la clase pueden reservarte los alumnos.
              </p>
              <div className="sm:col-span-2">
                <SubmitButton pendingText="Guardando…">Guardar perfil</SubmitButton>
              </div>
            </ActionForm>
          </section>

          {/* Materias */}
          <section id="materias" className="card scroll-mt-24 p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><GraduationCap className="h-5 w-5 text-brand-600" /> Materias que enseñás</h2>
            <p className="mb-4 mt-1 text-sm text-slate-500">Elegí hasta 10. Con estas materias te encuentran los alumnos; los precios y la duración de cada clase los definís en <Link href="/panel/profesor/servicios" className="font-semibold text-brand-600">Servicios y precios</Link>.</p>
            <ActionForm action={updateTeacherSubjectsAction} className="space-y-4" keepValues>
              <SubjectPicker subjects={subjects} selected={teacher.subjects.map((x) => x.id)} />
              <SubmitButton pendingText="Guardando…">Guardar materias</SubmitButton>
            </ActionForm>
          </section>

          {/* Cuenta bancaria */}
          <section id="banco" className="card scroll-mt-24 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Landmark className="h-5 w-5 text-brand-600" /> Cuenta bancaria para retiros</h2>
              {bank &&
                (bank.verifiedAt ? (
                  <span className="badge bg-emerald-100 text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" /> Verificada el {fmtDateTime(bank.verifiedAt)}</span>
                ) : (
                  <span className="badge bg-amber-100 text-amber-700">Pendiente de verificación</span>
                ))}
            </div>
            <p className="mb-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Los retiros se transfieren solo a una cuenta a tu nombre. Si modificás cualquier dato, la cuenta vuelve a quedar pendiente de verificación por el equipo de Finanzas.
            </p>
            <ActionForm action={saveBankAccountAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="holderName">Titular de la cuenta</label>
                <input id="holderName" name="holderName" className="input" required defaultValue={bank?.holderName ?? user.name} />
              </div>
              <div>
                <label className="label" htmlFor="holderDoc">CI o RUC del titular</label>
                <input id="holderDoc" name="holderDoc" className="input" required defaultValue={bank?.holderDoc ?? ""} placeholder="1234567" />
              </div>
              <div>
                <label className="label" htmlFor="bank">Banco</label>
                <select id="bank" name="bank" className="input" required defaultValue={bank?.bank ?? ""}>
                  <option value="" disabled>Seleccioná tu banco</option>
                  {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="accountType">Tipo de cuenta</label>
                <select id="accountType" name="accountType" className="input" required defaultValue={bank?.accountType ?? "Caja de ahorro"}>
                  <option value="Caja de ahorro">Caja de ahorro</option>
                  <option value="Cuenta corriente">Cuenta corriente</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="accountNumber">Número de cuenta</label>
                <input id="accountNumber" name="accountNumber" className="input" inputMode="numeric" required defaultValue={bank?.accountNumber ?? ""} />
              </div>
              <div>
                <label className="label" htmlFor="alias">Alias (SIPAP, opcional)</label>
                <input id="alias" name="alias" className="input" defaultValue={bank?.alias ?? ""} placeholder="CI, teléfono o alias" />
              </div>
              <div className="sm:col-span-2">
                <SubmitButton pendingText="Guardando…">{bank ? "Actualizar cuenta" : "Guardar cuenta"}</SubmitButton>
              </div>
            </ActionForm>
          </section>
        </div>

        {/* Columna lateral */}
        <div className="space-y-6">
          <section className="card p-5 text-center">
            <AvatarUpload name={user.name} src={user.avatarUrl} size={96} />
            <p className="mt-3 font-bold text-navy-900">{user.name}</p>
            <p className="text-sm text-slate-500">{teacher.headline || "Sin titular"}</p>
            {teacher.ratingCount > 0 && (
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-600">
                <Stars value={teacher.ratingAvg} /> {teacher.ratingAvg.toFixed(1)} ({teacher.ratingCount})
              </p>
            )}
            <div className="mt-3"><StatusBadge status={teacher.status} /></div>
            <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-left text-xs">
              <p className="font-semibold text-slate-500">Tu enlace público</p>
              <Link href={`/profesor/${teacher.slug}`} target="_blank" className="break-all font-medium text-brand-600 hover:underline">
                /profesor/{teacher.slug}
              </Link>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold text-navy-900"><BadgeCheck className="h-5 w-5 text-brand-600" /> Estado de revisión</h2>
            <p className="mt-2 text-sm text-slate-600">{STATUS_TEXT[teacher.status]}</p>
            {teacher.reviewNote && ["REJECTED", "NEEDS_UPDATE", "SUSPENDED"].includes(teacher.status) && (
              <div className="mt-3 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p><span className="font-semibold">Observación:</span> {teacher.reviewNote}</p>
              </div>
            )}
            <ul className="mt-4 space-y-2 text-sm">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${c.ok ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>
                    {c.ok ? "✓" : "•"}
                  </span>
                  <span className={c.ok ? "text-slate-700" : "text-slate-500"}>{c.label}</span>
                </li>
              ))}
            </ul>
            {canSubmit && (
              <ActionForm action={submitForReviewAction} className="mt-4">
                <SubmitButton className="btn btn-primary w-full" pendingText="Enviando…">
                  <Send className="h-4 w-4" /> Enviar a revisión
                </SubmitButton>
                <p className="mt-2 text-center text-xs text-slate-400">Guardá tus cambios antes de enviar.</p>
              </ActionForm>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
