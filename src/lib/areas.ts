/**
 * Áreas del catálogo. Además de las materias escolares, AulaLive ofrece:
 * - Consultas con profesionales (psicología y familia, asesoría legal, negocios): se habla de "consultas" y "profesionales".
 * - Clases prácticas (cocina, belleza): se habla de "clases" y "profesores", como el resto.
 * Las consultas usan el mismo sistema de reservas: 50 minutos, pago por adelantado y aula virtual.
 */

export type AreaKind = "clases" | "psicologia" | "legal" | "negocios";

/** Categorías de materia (Subject.category) que son consultas con profesionales. */
const CONSULT_CATEGORIES: Record<string, Exclude<AreaKind, "clases">> = {
  "Psicología y familia": "psicologia",
  "Asesoría legal": "legal",
  "Negocios y emprendimiento": "negocios",
};

export function areaKind(category: string): AreaKind {
  return CONSULT_CATEGORIES[category] ?? "clases";
}

export function isConsultation(category: string) {
  return areaKind(category) !== "clases";
}

/** Palabras para hablar de una materia según su área ("Clases de Inglés" / "Consultas de Psicología"). */
export function areaWords(category: string) {
  const consult = isConsultation(category);
  return consult
    ? { consult, Plural: "Consultas", plural: "consultas", singular: "consulta", pro: "profesional", pros: "profesionales", Pros: "Profesionales" }
    : { consult, Plural: "Clases", plural: "clases", singular: "clase", pro: "profesor", pros: "profesores", Pros: "Profesores" };
}

/** Aviso importante que se muestra en las páginas de cada área de consultas. */
export const AREA_NOTICE: Record<Exclude<AreaKind, "clases">, { title: string; text: string }> = {
  psicologia: {
    title: "Profesionales con principios y valores",
    text:
      "Las consultas las dan psicólogos y orientadores con título verificado por AulaLive, con un enfoque basado en principios y valores. Son para hombres y mujeres, en forma individual, en pareja o en familia. No es un servicio de emergencias: si vos o alguien cercano está en peligro, llamá al 911 o acudí a la guardia del hospital más cercano.",
  },
  legal: {
    title: "Abogados matriculados",
    text:
      "Las consultas las dan abogados con título y matrícula verificados por AulaLive. En la consulta te orientan sobre tus derechos, las leyes que aplican y los pasos a seguir. Si después necesitás que te representen en un juicio, eso es un servicio aparte que no está incluido en la consulta.",
  },
  negocios: {
    title: "Asesores con experiencia real",
    text:
      "Las consultas las dan administradores, contadores, economistas y asesores financieros verificados por AulaLive. Te ayudan a ordenar ideas, números y decisiones; las decisiones e inversiones finales son siempre tuyas.",
  },
};

/** Las tres áreas de consulta, para mostrarlas juntas (inicio, materias). */
export const CONSULT_AREAS = [
  {
    kind: "psicologia" as const,
    category: "Psicología y familia",
    title: "Psicología, pareja y familia",
    text: "Consultas con psicólogos y orientadores para vos, tu matrimonio, tu noviazgo o tu familia, basadas en principios y valores.",
    icon: "brain",
    color: "#7c3aed",
  },
  {
    kind: "legal" as const,
    category: "Asesoría legal",
    title: "Consultas con abogados",
    text: "Divorcios, derechos de niños y adolescentes, derecho penal, laboral y cualquier trámite legal. Orientación clara con abogados matriculados.",
    icon: "scale",
    color: "#334155",
  },
  {
    kind: "negocios" as const,
    category: "Negocios y emprendimiento",
    title: "Negocios y emprendimiento",
    text: "¿Querés crear tu empresa o hacer crecer tu negocio? Consultá con administradores, economistas y asesores financieros.",
    icon: "rocket",
    color: "#f59e0b",
  },
];
