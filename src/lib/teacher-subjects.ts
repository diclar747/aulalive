import "server-only";
import { db } from "./db";

export const MAX_TEACHER_SUBJECTS = 10;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Materias activas para elegir, en el orden del catálogo. */
export function activeSubjects() {
  return db.subject.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, category: true } });
}

/** Lee y valida las materias elegidas en un formulario (campo `subjects`, múltiple). */
export async function parseTeacherSubjects(fd: FormData): Promise<{ ids: string[] } | { error: string }> {
  const raw = [...new Set(fd.getAll("subjects").map(String))];
  if (raw.length === 0) return { error: "Elegí al menos una materia que vas a enseñar." };
  if (raw.length > MAX_TEACHER_SUBJECTS) return { error: `Podés elegir hasta ${MAX_TEACHER_SUBJECTS} materias.` };
  if (!raw.every((id) => UUID_RE.test(id))) return { error: "Materia inválida." };
  const found = await db.subject.count({ where: { id: { in: raw }, active: true } });
  if (found !== raw.length) return { error: "Alguna de las materias elegidas ya no está disponible." };
  return { ids: raw };
}
