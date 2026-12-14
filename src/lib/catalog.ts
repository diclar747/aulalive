import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { getAvailableSlots } from "./bookings";
import { CLASS_MINUTES } from "./pricing";
import type { TeacherCardData } from "@/components/teacher-card";

const include = {
  user: { select: { name: true, avatarUrl: true } },
  services: { where: { active: true }, include: { subject: true } },
} satisfies Prisma.TeacherProfileInclude;

type Row = Prisma.TeacherProfileGetPayload<{ include: typeof include }>;

export async function toCard(t: Row, withSlots = false): Promise<TeacherCardData> {
  const subjects = new Map<string, { name: string; icon: string; color: string }>();
  for (const s of t.services) subjects.set(s.subject.id, { name: s.subject.name, icon: s.subject.icon, color: s.subject.color });
  const individual = t.services.filter((s) => s.modality === "INDIVIDUAL");
  const minPrice = individual.length ? Math.min(...individual.map((s) => s.price)) : null;
  let nextSlots: string[] | undefined;
  if (withSlots && individual[0]) {
    nextSlots = (await getAvailableSlots(t.id, CLASS_MINUTES, 7)).slice(0, 3).map((s) => s.startAt);
  }
  return {
    slug: t.slug,
    name: t.user.name,
    avatarUrl: t.user.avatarUrl,
    headline: t.headline,
    city: t.city,
    languages: t.languages,
    levels: t.levels,
    ratingAvg: t.ratingAvg,
    ratingCount: t.ratingCount,
    minPrice,
    subjects: [...subjects.values()],
    nextSlots,
  };
}

/** Ejecuta `fn` sobre `items` con concurrencia acotada (no agota el pool de conexiones de Prisma). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const SLOT_CONCURRENCY = 4;

/** Solo profesores aprobados cuya cuenta sigue activa y con rol de profesor. */
const VISIBLE_TEACHER = { status: "APPROVED", user: { status: "ACTIVE", role: "TEACHER" } } satisfies Prisma.TeacherProfileWhereInput;

export type TeacherFilters ={ q?: string; materia?: string; modalidad?: string; max?: number; orden?: string; nivel?: string };

export async function searchTeachers(f: TeacherFilters) {
  const serviceWhere: Prisma.TeacherServiceWhereInput = {
    active: true,
    ...(f.materia ? { subject: { slug: f.materia } } : {}),
    ...(f.modalidad === "grupal" ? { modality: "GROUP" } : f.modalidad === "individual" ? { modality: "INDIVIDUAL" } : {}),
    ...(f.max ? { price: { lte: f.max } } : {}),
    ...(f.nivel ? { level: { contains: f.nivel, mode: "insensitive" } } : {}),
  };
  const where: Prisma.TeacherProfileWhereInput = {
    ...VISIBLE_TEACHER,
    services: { some: serviceWhere },
    ...(f.q
      ? {
          OR: [
            { user: { name: { contains: f.q, mode: "insensitive" } } },
            { headline: { contains: f.q, mode: "insensitive" } },
            { bio: { contains: f.q, mode: "insensitive" } },
            { services: { some: { active: true, OR: [{ title: { contains: f.q, mode: "insensitive" } }, { subject: { name: { contains: f.q, mode: "insensitive" } } }] } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.TeacherProfileOrderByWithRelationInput[] =
    f.orden === "experiencia" ? [{ experienceYears: "desc" }] : f.orden === "resenas" ? [{ ratingCount: "desc" }] : [{ featured: "desc" }, { ratingAvg: "desc" }];
  const rows = await db.teacherProfile.findMany({ where, include, orderBy, take: 60 });
  const cards = await mapLimit(rows, SLOT_CONCURRENCY, (r) => toCard(r, true));
  if (f.orden === "precio") cards.sort((a, b) => (a.minPrice ?? 1e12) - (b.minPrice ?? 1e12));
  return cards;
}

export async function featuredTeachers(limit = 6) {
  const rows = await db.teacherProfile.findMany({
    where: { ...VISIBLE_TEACHER, services: { some: { active: true } } },
    include,
    orderBy: [{ featured: "desc" }, { ratingAvg: "desc" }],
    take: limit,
  });
  return mapLimit(rows, SLOT_CONCURRENCY, (r) => toCard(r, true));
}
