/** Posicionamiento en buscadores (SEO) de AulaLive: dirección pública, palabras clave y textos por materia. */

export const SITE_NAME = "AulaLive";

/** Dirección pública del sitio (APP_URL en el servidor). Sin barra final. */
export const SITE_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://aulalive.cd.com.py").replace(/\/+$/, "");

export const abs = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export const SITE_DESCRIPTION =
  "Clases particulares online en vivo con profesores verificados de Paraguay: matemáticas, física, química, inglés, portugués, guaraní, programación, ingreso a la UNA y más. Reservá tu horario, pagá con QR o tarjeta en guaraníes y aprendé desde casa.";

/** Ciudades principales: se usan en textos y palabras clave (las clases son online, para todo el país). */
export const CITIES = [
  "Asunción", "Ciudad del Este", "Encarnación", "San Lorenzo", "Luque", "Capiatá", "Lambaré", "Fernando de la Mora",
  "Limpio", "Ñemby", "Mariano Roque Alonso", "Pedro Juan Caballero", "Concepción", "Coronel Oviedo", "Villarrica",
  "Caaguazú", "Itauguá", "Pilar", "Hernandarias", "Presidente Franco",
];

export const BASE_KEYWORDS = [
  "clases online Paraguay", "clases particulares online", "clases particulares Paraguay", "profesor particular Paraguay",
  "clases en vivo", "cursos online Paraguay", "cursos en línea Paraguay", "educación online Paraguay", "aula virtual Paraguay",
  "tutorías online", "apoyo escolar online", "clases virtuales", "profesores online", "plataforma de clases en vivo",
  "clases particulares Asunción", "profesor particular Asunción", "clases online Ciudad del Este", "clases online Encarnación",
  "clases particulares San Lorenzo", "clases particulares Luque", "clases de apoyo Paraguay", "preparación ingreso UNA",
  "curso de ingreso universitario Paraguay", "curso probatorio de ingreso CPI", "examen de ingreso Medicina UNA",
  "ingreso a Ingeniería FIUNA", "clases de matemáticas online", "clases de inglés online Paraguay", "clases de portugués Paraguay",
  "clases de guaraní online", "clases de programación Paraguay", "clases grupales online", "talleres online Paraguay",
  "trabajar como profesor online", "dar clases online Paraguay", "ganar dinero enseñando", "pago con QR guaraníes",
  "clases para colegio", "clases para universidad", "bachillerato Paraguay", "educación escolar básica", "AulaLive",
];

export type SubjectSeo = {
  /** Temas concretos que se enseñan (para el texto y los datos estructurados). */
  topics: string[];
  /** Exámenes, certificaciones o metas típicas en Paraguay. */
  goals?: string[];
  /** Búsquedas reales que hace la gente. */
  keywords: string[];
};

export const SUBJECT_SEO: Record<string, SubjectSeo> = {
  matematicas: {
    topics: ["Álgebra", "Aritmética", "Geometría y trigonometría", "Funciones y gráficas", "Cálculo diferencial e integral", "Estadística y probabilidad", "Matemática financiera"],
    goals: ["Ingreso a la UNA (FIUNA, Medicina, Ciencias Económicas)", "Exámenes de colegio y bachillerato", "Materias de universidad"],
    keywords: ["clases de matemáticas online", "profesor de matemáticas particular", "clases de matemáticas Paraguay", "clases de álgebra", "clases de cálculo", "matemáticas para el ingreso", "profesor de matemáticas Asunción", "clases de geometría", "matemática para el CPI", "ayuda con matemáticas colegio"],
  },
  fisica: {
    topics: ["Cinemática y dinámica", "Trabajo y energía", "Electricidad y magnetismo", "Ondas y óptica", "Termodinámica", "Física universitaria"],
    goals: ["Ingreso a Ingeniería (FIUNA) y Politécnica", "Física del bachillerato científico", "Física I y II en la universidad"],
    keywords: ["clases de física online", "profesor de física particular", "física para el ingreso", "clases de física Paraguay", "física FIUNA", "ejercicios de física resueltos", "física universitaria clases"],
  },
  quimica: {
    topics: ["Química general", "Estequiometría", "Química orgánica", "Soluciones y reacciones", "Tabla periódica", "Química para Medicina"],
    goals: ["Ingreso a Medicina y Ciencias Químicas (UNA)", "Química de colegio", "Química universitaria"],
    keywords: ["clases de química online", "profesor de química particular", "química para el ingreso a Medicina", "clases de química Paraguay", "química orgánica clases", "estequiometría ejercicios"],
  },
  ingles: {
    topics: ["Conversación", "Gramática", "Inglés para niños", "Inglés para adultos", "Inglés para negocios", "Pronunciación"],
    goals: ["Cambridge (A2 Key, B1, B2 First, C1)", "IELTS", "TOEFL", "Entrevistas de trabajo y viajes"],
    keywords: ["clases de inglés online Paraguay", "profesor de inglés particular", "curso de inglés en línea", "inglés para adultos", "inglés para niños online", "preparación IELTS Paraguay", "preparación TOEFL", "examen Cambridge Paraguay", "conversación en inglés", "clases de inglés Asunción"],
  },
  portugues: {
    topics: ["Portugués de Brasil", "Conversación", "Gramática", "Portugués para negocios", "Portugués para estudiar en Brasil"],
    goals: ["Celpe-Bras", "Estudiar Medicina en Brasil", "Trabajo y comercio en frontera"],
    keywords: ["clases de portugués online", "profesor de portugués Paraguay", "curso de portugués en línea", "preparación Celpe-Bras", "portugués para estudiar en Brasil", "portugués Ciudad del Este", "portugués Pedro Juan Caballero"],
  },
  aleman: {
    topics: ["Alemán desde cero", "Gramática alemana", "Conversación", "Alemán para estudiar y trabajar en Alemania"],
    goals: ["Goethe-Zertifikat A1 a C1", "Becas y estudios en Alemania"],
    keywords: ["clases de alemán online", "profesor de alemán Paraguay", "curso de alemán en línea", "preparación Goethe Paraguay", "alemán para principiantes"],
  },
  frances: {
    topics: ["Francés general", "Conversación", "Gramática", "Francés para viajes y estudios"],
    goals: ["DELF y DALF", "Estudios en Francia y Canadá"],
    keywords: ["clases de francés online", "profesor de francés Paraguay", "curso de francés en línea", "preparación DELF", "francés para principiantes"],
  },
  guarani: {
    topics: ["Guaraní oral", "Gramática guaraní", "Lectura y escritura", "Cultura paraguaya", "Guaraní para extranjeros"],
    goals: ["Guaraní del colegio", "Guaraní para el trabajo y la atención al público", "Concursos públicos"],
    keywords: ["clases de guaraní online", "profesor de guaraní", "curso de guaraní", "aprender guaraní", "guaraní para principiantes", "guaraní para extranjeros", "ñe'ẽ guaraní clases"],
  },
  italiano: {
    topics: ["Italiano desde cero", "Conversación", "Gramática", "Italiano para la ciudadanía"],
    goals: ["Certificación CILS / CELI", "Trámite de ciudadanía italiana"],
    keywords: ["clases de italiano online", "profesor de italiano Paraguay", "curso de italiano en línea", "italiano para la ciudadanía", "italiano para principiantes"],
  },
  programacion: {
    topics: ["Python", "JavaScript", "Desarrollo web (HTML, CSS, React)", "Bases de datos SQL", "Algoritmos y lógica", "Programación para niños"],
    goals: ["Primer trabajo como programador", "Materias de Informática en la universidad", "Proyectos propios"],
    keywords: ["clases de programación online", "curso de programación Paraguay", "aprender Python", "curso de JavaScript", "desarrollo web curso", "programación para principiantes", "clases de programación para niños", "profesor de programación"],
  },
  musica: {
    topics: ["Guitarra", "Piano y teclado", "Arpa paraguaya", "Teoría musical", "Canto", "Lectura de partituras"],
    goals: ["Aprender un instrumento desde cero", "Preparación para conservatorio"],
    keywords: ["clases de guitarra online", "clases de piano online", "clases de arpa paraguaya", "profesor de música Paraguay", "teoría musical clases", "clases de canto online"],
  },
  biologia: {
    topics: ["Biología celular", "Genética", "Anatomía y fisiología", "Ecología", "Biología para Medicina"],
    goals: ["Ingreso a Medicina y Odontología", "Biología del colegio"],
    keywords: ["clases de biología online", "biología para el ingreso a Medicina", "profesor de biología Paraguay", "anatomía clases", "genética ejercicios"],
  },
  historia: {
    topics: ["Historia del Paraguay", "Guerra de la Triple Alianza y del Chaco", "Historia universal", "Historia americana", "Ciencias sociales"],
    goals: ["Historia del colegio", "Concursos y exámenes de ingreso"],
    keywords: ["clases de historia online", "historia del Paraguay clases", "profesor de historia", "ciencias sociales colegio", "historia para el ingreso"],
  },
  lengua: {
    topics: ["Comprensión lectora", "Redacción y ortografía", "Gramática castellana", "Literatura paraguaya y universal", "Oratoria"],
    goals: ["Castellano del colegio", "Ingreso universitario", "Redacción de tesis y monografías"],
    keywords: ["clases de lengua y literatura", "clases de castellano online", "redacción y ortografía curso", "comprensión lectora clases", "ayuda con tesis Paraguay"],
  },
  geografia: {
    topics: ["Geografía del Paraguay", "Geografía universal", "Cartografía", "Geografía económica"],
    goals: ["Geografía del colegio", "Exámenes de ingreso"],
    keywords: ["clases de geografía online", "geografía del Paraguay", "profesor de geografía", "geografía colegio Paraguay"],
  },
  filosofia: {
    topics: ["Introducción a la filosofía", "Ética", "Lógica", "Historia de la filosofía"],
    goals: ["Filosofía del bachillerato", "Materias de universidad"],
    keywords: ["clases de filosofía online", "profesor de filosofía", "lógica clases", "ética y filosofía colegio"],
  },
  estadistica: {
    topics: ["Estadística descriptiva", "Probabilidad", "Inferencia y pruebas de hipótesis", "Regresión", "Excel, SPSS y R"],
    goals: ["Estadística en la universidad", "Análisis de datos para tesis"],
    keywords: ["clases de estadística online", "profesor de estadística", "estadística para tesis", "probabilidad ejercicios", "SPSS clases"],
  },
  contabilidad: {
    topics: ["Contabilidad general", "Costos", "Tributación paraguaya (IVA, IRE, IRP)", "Estados financieros", "Marangatu y SET"],
    goals: ["Materias de Ciencias Contables", "Llevar la contabilidad de un negocio"],
    keywords: ["clases de contabilidad online", "curso de contabilidad Paraguay", "tributación paraguaya curso", "IVA IRE IRP clases", "profesor de contabilidad"],
  },
  economia: {
    topics: ["Microeconomía", "Macroeconomía", "Finanzas personales", "Economía paraguaya", "Matemática financiera"],
    goals: ["Ciencias Económicas en la universidad", "Ordenar las finanzas personales"],
    keywords: ["clases de economía online", "microeconomía clases", "macroeconomía clases", "finanzas personales curso", "profesor de economía Paraguay"],
  },
  informatica: {
    topics: ["Computación básica", "Word", "Excel (básico a avanzado)", "PowerPoint", "Google Workspace", "Herramientas digitales"],
    goals: ["Mejorar en el trabajo", "Informática del colegio", "Adultos mayores que empiezan"],
    keywords: ["curso de Excel online", "clases de computación", "curso de informática Paraguay", "Excel avanzado curso", "computación para adultos mayores", "curso de Word"],
  },
  arte: {
    topics: ["Dibujo artístico", "Pintura", "Ilustración digital", "Dibujo técnico", "Arte para niños"],
    goals: ["Portafolio para Arquitectura y Diseño", "Aprender por hobby"],
    keywords: ["clases de dibujo online", "clases de pintura", "ilustración digital curso", "dibujo técnico clases", "arte para niños online"],
  },
  "apoyo-escolar": {
    topics: ["Tareas del colegio", "Matemática y Castellano de primaria", "Materias de secundaria", "Técnicas de estudio", "Preparación de exámenes"],
    goals: ["Educación Escolar Básica (EEB)", "Nivel medio y bachillerato", "Recuperatorios y exámenes finales"],
    keywords: ["apoyo escolar online", "profesor particular para niños", "ayuda con las tareas", "clases de apoyo primaria", "clases de apoyo secundaria", "maestra particular online", "recuperatorio colegio Paraguay"],
  },
  ingreso: {
    topics: ["Matemática para el ingreso", "Física y Química", "Biología", "Castellano y comprensión lectora", "Simulacros de examen"],
    goals: ["CPI de la FIUNA", "Ingreso a Medicina (UNA, UNI, UNCA)", "Ingreso a Ciencias Económicas y Arquitectura", "Academia Militar y Policía"],
    keywords: ["curso de ingreso UNA", "preparación ingreso Medicina Paraguay", "CPI FIUNA", "curso probatorio de ingreso", "ingreso a Ingeniería UNA", "preparación examen de ingreso", "ingreso universitario online", "ingreso Academia Militar", "ingreso Policía Nacional curso"],
  },
};

/** Datos de SEO de una materia, con un respaldo para materias nuevas que cargue la administración. */
export function subjectSeo(s: { slug: string; name: string; description: string }): SubjectSeo {
  const known = SUBJECT_SEO[s.slug];
  if (known) return known;
  const n = s.name.toLowerCase();
  return {
    topics: s.description.split(/,| y /).map((x) => x.trim().replace(/\.$/, "")).filter(Boolean).slice(0, 6),
    keywords: [`clases de ${n} online`, `profesor de ${n} particular`, `clases de ${n} Paraguay`, `curso de ${n} en línea`],
  };
}

export function subjectKeywords(s: { slug: string; name: string; description: string }) {
  const n = s.name.toLowerCase();
  return [...new Set([
    ...subjectSeo(s).keywords,
    `clases de ${n} online`, `clases de ${n} en vivo`, `clases particulares de ${n}`, `profesor de ${n} Paraguay`,
    `clases de ${n} Asunción`, `clases de ${n} Ciudad del Este`, `clases de ${n} Encarnación`, `curso de ${n} online Paraguay`,
  ])];
}

/** Convierte datos estructurados (schema.org) en texto seguro para un <script type="application/ld+json">. */
export function ldJson(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export const ORGANIZATION_LD = {
  "@type": "EducationalOrganization",
  "@id": `${SITE_URL}/#organizacion`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: abs("/icons/icon-512.png"),
  description: SITE_DESCRIPTION,
  slogan: "Educa · Aprende · Crece",
  areaServed: { "@type": "Country", name: "Paraguay" },
  address: { "@type": "PostalAddress", addressCountry: "PY", addressLocality: "Asunción" },
  knowsLanguage: ["es", "gn"],
};

/** Imagen y datos comunes para compartir en redes (WhatsApp, Facebook, etc.). Cada página los completa con su título. */
export const OG_BASE = {
  type: "website" as const,
  locale: "es_PY",
  siteName: SITE_NAME,
  images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "AulaLive — Clases particulares online en vivo en Paraguay" }],
};

/** "a, b y c" */
export const joinEs = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`);
