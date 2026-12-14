import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { abs } from "@/lib/seo";

// Se arma en cada pedido con los datos actuales (profesores aprobados, materias y clases grupales nuevas).
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [subjects, teachers, lastGroup] = await Promise.all([
    db.subject.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { slug: true } }),
    db.teacherProfile.findMany({
      where: { status: "APPROVED", user: { status: "ACTIVE", role: "TEACHER" } },
      orderBy: [{ featured: "desc" }, { ratingAvg: "desc" }],
      select: { slug: true, updatedAt: true, featured: true, user: { select: { avatarUrl: true } } },
    }),
    db.booking.findFirst({ where: { modality: "GROUP", status: "CONFIRMED", startAt: { gt: now } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const latest = teachers.reduce((d, t) => (t.updatedAt > d ? t.updatedAt : d), new Date(0));
  const page = (path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"], lastModified: Date = now) => ({
    url: abs(path), lastModified, changeFrequency, priority,
  });
  return [
    page("/", 1, "daily"),
    page("/materias", 0.9, "weekly"),
    page("/profesores", 0.9, "daily", latest.getTime() ? latest : now),
    page("/clases-grupales", 0.8, "daily", lastGroup?.createdAt ?? now),
    page("/como-funciona", 0.6, "monthly"),
    page("/preguntas-frecuentes", 0.6, "monthly"),
    page("/registro-profesor", 0.7, "monthly"),
    page("/registro-alumno", 0.6, "monthly"),
    page("/contacto", 0.4, "yearly"),
    page("/politicas", 0.4, "monthly"),
    page("/terminos", 0.2, "yearly"),
    page("/privacidad", 0.2, "yearly"),
    ...subjects.map((s) => page(`/materias/${s.slug}`, 0.85, "weekly")),
    ...teachers.map((t) => ({
      ...page(`/profesor/${t.slug}`, t.featured ? 0.8 : 0.7, "weekly", t.updatedAt),
      ...(t.user.avatarUrl ? { images: [t.user.avatarUrl.startsWith("http") ? t.user.avatarUrl : abs(t.user.avatarUrl)] } : {}),
    })),
  ];
}
