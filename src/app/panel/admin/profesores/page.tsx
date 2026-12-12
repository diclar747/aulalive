import Link from "next/link";
import type { ReactNode } from "react";
import type { Prisma, TeacherStatus } from "@prisma/client";
import {
  BadgeCheck, Ban, BookOpen, Briefcase, CheckCircle2, Clock, Eye, GraduationCap, Landmark, Mail, MapPin, MessageSquareWarning, Phone, Star, XCircle,
} from "lucide-react";
import { db } from "@/lib/db";
import { ADMIN_ROLES, can, requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { teacherDecisionAction, toggleTeacherFeaturedAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, Badge, EmptyState, PageHeader, Stars, StatusBadge, STATUS_LABEL } from "@/components/ui";

export const metadata = { title: "Profesores · Panel de Administración" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const STATUSES: TeacherStatus[] = ["SUBMITTED", "IN_REVIEW", "NEEDS_UPDATE", "APPROVED", "REJECTED", "SUSPENDED", "DRAFT"];
const PENDING: TeacherStatus[] = ["SUBMITTED", "IN_REVIEW"];

// Debe coincidir con las transiciones validadas en src/app/actions/admin.ts
const CAN_GO: Record<"IN_REVIEW" | "APPROVED" | "REJECTED" | "NEEDS_UPDATE" | "SUSPENDED", TeacherStatus[]> = {
  IN_REVIEW: ["SUBMITTED"],
  APPROVED: ["SUBMITTED", "IN_REVIEW", "NEEDS_UPDATE", "REJECTED", "SUSPENDED"],
  REJECTED: ["SUBMITTED", "IN_REVIEW", "NEEDS_UPDATE"],
  NEEDS_UPDATE: ["SUBMITTED", "IN_REVIEW", "APPROVED"],
  SUSPENDED: ["SUBMITTED", "IN_REVIEW", "APPROVED", "NEEDS_UPDATE"],
};

const include = {
  user: { select: { name: true, avatarUrl: true, email: true, phone: true, status: true, createdAt: true } },
  bankAccount: { select: { bank: true, verifiedAt: true } },
  services: { where: { active: true }, select: { id: true, title: true, subject: { select: { name: true } } }, take: 6 },
  subjects: { select: { id: true, name: true }, orderBy: { name: "asc" } },
  _count: { select: { services: true, bookings: true } },
} satisfies Prisma.TeacherProfileInclude;

type Teacher = Prisma.TeacherProfileGetPayload<{ include: typeof include }>;

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active ? "bg-brand-gradient text-white shadow" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"}`}
    >
      {children}
    </Link>
  );
}

function NoteForm({ teacherId, decision, label, placeholder, className, icon }: { teacherId: string; decision: string; label: string; placeholder: string; className: string; icon: ReactNode }) {
  return (
    <details className="group">
      <summary className={`${className} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{icon}{label}</summary>
      <div className="mt-2 w-72 max-w-full rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-lg">
        <ActionForm action={teacherDecisionAction}>
          <input type="hidden" name="teacherId" value={teacherId} />
          <input type="hidden" name="decision" value={decision} />
          <label className="label">Motivo / nota para el profesor</label>
          <textarea name="note" required minLength={5} rows={3} className="input" placeholder={placeholder} />
          <div className="mt-2 flex justify-end">
            <SubmitButton className={`${className}`}>Confirmar</SubmitButton>
          </div>
        </ActionForm>
      </div>
    </details>
  );
}

function TeacherActions({ t }: { t: Teacher }) {
  const allowed = (d: keyof typeof CAN_GO) => CAN_GO[d].includes(t.status);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowed("IN_REVIEW") && (
        <ActionForm action={teacherDecisionAction}>
          <input type="hidden" name="teacherId" value={t.id} />
          <input type="hidden" name="decision" value="IN_REVIEW" />
          <SubmitButton className="btn btn-ghost btn-sm"><Eye className="h-4 w-4" />Tomar en revisión</SubmitButton>
        </ActionForm>
      )}
      {allowed("APPROVED") && (
        <ActionForm action={teacherDecisionAction}>
          <input type="hidden" name="teacherId" value={t.id} />
          <input type="hidden" name="decision" value="APPROVED" />
          <SubmitButton className="btn btn-success btn-sm">
            <CheckCircle2 className="h-4 w-4" />
            {t.status === "SUSPENDED" ? "Reactivar" : "Aprobar"}
          </SubmitButton>
        </ActionForm>
      )}
      {allowed("NEEDS_UPDATE") && (
        <NoteForm teacherId={t.id} decision="NEEDS_UPDATE" label="Pedir actualización" placeholder="Ej.: agregá tu título y una foto de perfil" className="btn btn-outline btn-sm" icon={<MessageSquareWarning className="h-4 w-4" />} />
      )}
      {allowed("REJECTED") && (
        <NoteForm teacherId={t.id} decision="REJECTED" label="Rechazar" placeholder="Motivo del rechazo" className="btn btn-danger btn-sm" icon={<XCircle className="h-4 w-4" />} />
      )}
      {allowed("SUSPENDED") && (
        <NoteForm teacherId={t.id} decision="SUSPENDED" label="Suspender" placeholder="Motivo de la suspensión" className="btn btn-danger btn-sm" icon={<Ban className="h-4 w-4" />} />
      )}
      {(t.status === "APPROVED" || t.featured) && (
        <ActionForm action={toggleTeacherFeaturedAction}>
          <input type="hidden" name="teacherId" value={t.id} />
          <SubmitButton className={`btn btn-sm ${t.featured ? "btn-ghost" : "btn-outline"}`}>
            <Star className={`h-4 w-4 ${t.featured ? "fill-amber-400 text-amber-400" : ""}`} />
            {t.featured ? "Quitar destacado" : "Destacar"}
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

function PendingCard({ t, manage }: { t: Teacher; manage: boolean }) {
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={t.user.name} src={t.user.avatarUrl} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-navy-900">{t.user.name}</h3>
            <StatusBadge status={t.status} />
          </div>
          <p className="text-sm font-medium text-brand-700">{t.headline || <span className="text-slate-400">Sin titular</span>}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{t.user.email}</span>
            {t.user.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{t.user.phone}</span>}
            {t.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{t.city}</span>}
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />Registrado {fmtDate(t.user.createdAt)}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 text-sm">
          <div>
            <p className="label">Biografía</p>
            <p className="whitespace-pre-line text-slate-700">{t.bio || <span className="text-slate-400">Sin biografía</span>}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="label flex items-center gap-1"><GraduationCap className="h-3.5 w-3.5" />Formación</p>
              <p className="text-slate-700">{t.education || <span className="text-slate-400">—</span>}</p>
            </div>
            <div>
              <p className="label flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" />Experiencia</p>
              <p className="text-slate-700">{t.experienceYears} año{t.experienceYears === 1 ? "" : "s"}</p>
            </div>
            <div>
              <p className="label">Idiomas</p>
              <p className="text-slate-700">{t.languages || "—"}</p>
            </div>
            <div>
              <p className="label">Niveles</p>
              <p className="text-slate-700">{t.levels || "—"}</p>
            </div>
          </div>
          <div className="mt-3">
            <p className="label">Materias que enseña</p>
            {t.subjects.length === 0 ? (
              <p className="text-sm text-slate-400">Sin materias elegidas</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {t.subjects.map((x) => <span key={x.id} className="badge bg-brand-50 text-brand-700">{x.name}</span>)}
              </div>
            )}
          </div>
        </div>
        <div className="space-y-3 text-sm">
          <div>
            <p className="label flex items-center gap-1"><BookOpen className="h-3.5 w-3.5" />Servicios ({t._count.services})</p>
            {t.services.length === 0 ? (
              <p className="text-slate-400">No cargó servicios activos</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {t.services.map((s) => (
                  <li key={s.id}><Badge tone="violet">{s.subject.name} · {s.title}</Badge></li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="label flex items-center gap-1"><Landmark className="h-3.5 w-3.5" />Cuenta bancaria</p>
            {t.bankAccount ? (
              <p className="flex items-center gap-2 text-slate-700">
                <Badge tone="green">Cargada</Badge> {t.bankAccount.bank}
                {t.bankAccount.verifiedAt && <Badge tone="blue">Verificada</Badge>}
              </p>
            ) : (
              <Badge tone="amber">Sin cuenta bancaria</Badge>
            )}
          </div>
          {t.reviewNote && (
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <b>Nota anterior:</b> {t.reviewNote}
            </div>
          )}
          <Link href={`/profesor/${t.slug}`} className="inline-flex text-xs font-semibold text-brand-600 hover:underline" target="_blank">
            Ver perfil público ↗
          </Link>
        </div>
      </div>

      {manage && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <TeacherActions t={t} />
        </div>
      )}
    </article>
  );
}

export default async function TeachersAdminPage({ searchParams }: { searchParams: SP }) {
  const me = await requireUser(ADMIN_ROLES);
  const manage = can.manageTeachers(me.role);
  const sp = await searchParams;
  const estadoRaw = typeof sp.estado === "string" ? sp.estado : "";
  const estado = (STATUSES as string[]).includes(estadoRaw) ? (estadoRaw as TeacherStatus) : estadoRaw === "PENDIENTES" ? "PENDIENTES" : "";

  const where: Prisma.TeacherProfileWhereInput =
    estado === "PENDIENTES" ? { status: { in: PENDING } } : estado ? { status: estado } : {};

  const [teachers, counts] = await Promise.all([
    db.teacherProfile.findMany({ where, include, orderBy: { createdAt: "desc" }, take: 300 }),
    db.teacherProfile.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: TeacherStatus) => counts.find((c) => c.status === s)?._count ?? 0;
  const pendingCount = count("SUBMITTED") + count("IN_REVIEW");

  const pending = teachers.filter((t) => PENDING.includes(t.status)).sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
  const rest = teachers.filter((t) => !PENDING.includes(t.status));

  return (
    <>
      <PageHeader title="Profesores" subtitle="Revisión y aprobación de perfiles, suspensiones y destacados" />
      {!manage && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Modo solo lectura: tu rol no puede aprobar ni suspender profesores.</p>
      )}

      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Filtrar por estado">
        <Chip href="/panel/admin/profesores" active={!estado}>Todos</Chip>
        <Chip href="/panel/admin/profesores?estado=PENDIENTES" active={estado === "PENDIENTES"}>Pendientes ({pendingCount})</Chip>
        {STATUSES.map((s) => (
          <Chip key={s} href={`/panel/admin/profesores?estado=${s}`} active={estado === s}>
            {STATUS_LABEL[s]} ({count(s)})
          </Chip>
        ))}
      </nav>

      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-navy-900">
            <BadgeCheck className="h-5 w-5 text-brand-600" /> Pendientes de revisión ({pending.length})
          </h2>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {pending.map((t) => <PendingCard key={t.id} t={t} manage={manage} />)}
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section className="card">
          <div className="overflow-x-auto">
            <table className="table min-w-[880px]">
              <thead>
                <tr>
                  <th>Profesor</th>
                  <th>Estado</th>
                  <th>Servicios</th>
                  <th>Reservas</th>
                  <th>Calificación</th>
                  <th>Banco</th>
                  <th>Alta</th>
                  {manage && <th className="text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {rest.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={t.user.name} src={t.user.avatarUrl} size={36} />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 font-semibold text-navy-900">
                            {t.user.name}
                            {t.featured && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Destacado" />}
                          </p>
                          <p className="max-w-[260px] truncate text-xs text-slate-500">{t.headline || t.user.email}</p>
                          {t.reviewNote && t.status !== "APPROVED" && <p className="max-w-[260px] truncate text-xs text-amber-700" title={t.reviewNote}>Nota: {t.reviewNote}</p>}
                        </div>
                      </div>
                    </td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{t._count.services}</td>
                    <td>{t._count.bookings}</td>
                    <td>
                      {t.ratingCount > 0 ? (
                        <span className="flex items-center gap-1"><Stars value={t.ratingAvg} /> <span className="text-xs text-slate-500">({t.ratingCount})</span></span>
                      ) : (
                        <span className="text-xs text-slate-400">Sin reseñas</span>
                      )}
                    </td>
                    <td>{t.bankAccount ? <Badge tone="green">Sí</Badge> : <Badge tone="gray">No</Badge>}</td>
                    <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(t.createdAt)}</td>
                    {manage && (
                      <td>
                        <div className="flex justify-end"><TeacherActions t={t} /></div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {teachers.length === 0 && <EmptyState title="No hay profesores con este filtro" text="Probá con otro estado." />}
    </>
  );
}
