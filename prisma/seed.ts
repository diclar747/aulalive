import { existsSync } from "node:fs";
import { join } from "node:path";
/* Datos de prueba de AulaLive. Ejecutar: npm run db:seed
   Contraseña de todas las cuentas demo: AulaLive2026! */
import { PrismaClient, type LedgerAccount, type Prisma } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { randomUUID } from "crypto";

const db = new PrismaClient();
const PASSWORD = "AulaLive2026!";
const H = 3600_000;

type Tx = Prisma.TransactionClient;
async function journal(tx: Tx, type: string, lines: { account: LedgerAccount; amount: number; teacherId?: string }[], ref: { bookingId?: string; paymentOrderId?: string; withdrawalId?: string; memo?: string; at?: Date }) {
  const journalId = randomUUID();
  if (lines.reduce((a, l) => a + l.amount, 0) !== 0) throw new Error("desbalanceado");
  await tx.ledgerEntry.createMany({
    data: lines.map((l) => ({
      journalId, journalType: type, account: l.account, amount: l.amount, teacherId: l.teacherId ?? null,
      bookingId: ref.bookingId ?? null, paymentOrderId: ref.paymentOrderId ?? null, withdrawalId: ref.withdrawalId ?? null,
      memo: ref.memo ?? "", createdAt: ref.at ?? new Date(),
    })),
  });
}

/** Hora redonda (Asunción = UTC-3) desplazada `days` días, a la hora local `hour`. */
function at(days: number, hour: number, minute = 0) {
  const now = new Date();
  const local = new Date(now.getTime() - 3 * H);
  const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, hour + 3, minute));
  return d;
}

async function main() {
  console.log("Limpiando datos…");
  await db.$transaction([
    db.ledgerEntry.deleteMany(), db.rtcSignal.deleteMany(), db.whiteboardEvent.deleteMany(), db.chatReaction.deleteMany(), db.chatMessage.deleteMany(), db.classroomFile.deleteMany(),
    db.classroomParticipant.deleteMany(), db.review.deleteMany(), db.paymentWebhook.deleteMany(), db.paymentOrder.deleteMany(),
    db.bookingStatusHistory.deleteMany(), db.bookingAttendee.deleteMany(), db.booking.deleteMany(), db.withdrawal.deleteMany(),
    db.bankAccount.deleteMany(), db.availabilityException.deleteMany(), db.availability.deleteMany(), db.teacherService.deleteMany(),
    db.favorite.deleteMany(), db.teacherProfile.deleteMany(), db.notification.deleteMany(), db.auditLog.deleteMany(),
    db.session.deleteMany(), db.user.deleteMany(), db.subject.deleteMany(), db.setting.deleteMany(),
  ]);

  const passwordHash = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });

  const subjectsData = [
    { slug: "matematicas", name: "Matemáticas", category: "Ciencias exactas", icon: "calculator", color: "#5b35f2", description: "Álgebra, cálculo, geometría, estadística y preparación para exámenes de ingreso." },
    { slug: "fisica", name: "Física", category: "Ciencias exactas", icon: "atom", color: "#2f6bff", description: "Mecánica, electricidad, ondas y física universitaria." },
    { slug: "quimica", name: "Química", category: "Ciencias naturales", icon: "flask", color: "#16a34a", description: "Química general, orgánica, estequiometría y laboratorio." },
    { slug: "ingles", name: "Inglés", category: "Idiomas", icon: "globe", color: "#e11d48", description: "Conversación, gramática y preparación de certificaciones (Cambridge, IELTS, TOEFL)." },
    { slug: "portugues", name: "Portugués", category: "Idiomas", icon: "globe", color: "#16a34a", description: "Portugués de Brasil para viajes, estudios y negocios. Preparación Celpe-Bras." },
    { slug: "aleman", name: "Alemán", category: "Idiomas", icon: "globe", color: "#334155", description: "Alemán desde cero hasta niveles avanzados. Preparación Goethe." },
    { slug: "frances", name: "Francés", category: "Idiomas", icon: "globe", color: "#2563eb", description: "Francés general, conversación y preparación DELF/DALF." },
    { slug: "guarani", name: "Guaraní", category: "Idiomas", icon: "globe", color: "#dc2626", description: "Guaraní oral y escrito, cultura y gramática." },
    { slug: "italiano", name: "Italiano", category: "Idiomas", icon: "globe", color: "#059669", description: "Italiano para principiantes, conversación y ciudadanía." },
    { slug: "programacion", name: "Programación", category: "Tecnología", icon: "code", color: "#0f172a", description: "Python, JavaScript, desarrollo web, bases de datos y algoritmos." },
    { slug: "musica", name: "Música", category: "Arte", icon: "music", color: "#f59e0b", description: "Guitarra, piano, teoría musical y arpa paraguaya." },
    { slug: "biologia", name: "Biología", category: "Ciencias naturales", icon: "dna", color: "#0d9488", description: "Biología celular, genética y anatomía." },
    { slug: "historia", name: "Historia", category: "Humanidades", icon: "landmark", color: "#9333ea", description: "Historia del Paraguay, universal y ciencias sociales." },
    { slug: "lengua", name: "Lengua y Literatura", category: "Humanidades", icon: "pen", color: "#c026d3", description: "Comprensión lectora, redacción, ortografía y literatura." },
    { slug: "geografia", name: "Geografía", category: "Humanidades", icon: "landmark", color: "#0891b2", description: "Geografía del Paraguay y del mundo." },
    { slug: "filosofia", name: "Filosofía", category: "Humanidades", icon: "book", color: "#7c3aed", description: "Filosofía, ética y lógica para colegio y universidad." },
    { slug: "estadistica", name: "Estadística", category: "Ciencias exactas", icon: "sigma", color: "#4f46e5", description: "Estadística descriptiva, probabilidad e inferencia." },
    { slug: "contabilidad", name: "Contabilidad", category: "Economía y negocios", icon: "calculator", color: "#0f766e", description: "Contabilidad general, costos y tributación paraguaya." },
    { slug: "economia", name: "Economía", category: "Economía y negocios", icon: "landmark", color: "#b45309", description: "Micro y macroeconomía, finanzas personales." },
    { slug: "informatica", name: "Informática", category: "Tecnología", icon: "code", color: "#1d4ed8", description: "Computación básica, Word, Excel y herramientas digitales." },
    { slug: "arte", name: "Dibujo y Arte", category: "Arte", icon: "palette", color: "#db2777", description: "Dibujo, pintura e ilustración digital." },
    { slug: "apoyo-escolar", name: "Apoyo escolar", category: "Apoyo escolar", icon: "book", color: "#ea580c", description: "Acompañamiento en tareas y materias de primaria y secundaria." },
    { slug: "ingreso", name: "Ingreso universitario", category: "Apoyo escolar", icon: "pen", color: "#0369a1", description: "Preparación para exámenes de ingreso a universidades." },
    // Consultas con profesionales y clases prácticas
    { slug: "psicologia", name: "Psicología", category: "Psicología y familia", icon: "brain", color: "#7c3aed", description: "Consultas con psicólogos para ansiedad, estrés, autoestima, duelo y situaciones personales difíciles, para hombres y mujeres, con un enfoque basado en principios y valores." },
    { slug: "pareja-matrimonio", name: "Pareja y matrimonio", category: "Psicología y familia", icon: "heart", color: "#e11d48", description: "Orientación para matrimonios y parejas: comunicación, conflictos, confianza, perdón y proyecto de vida en común, basada en principios y valores." },
    { slug: "noviazgo", name: "Noviazgo", category: "Psicología y familia", icon: "heart-handshake", color: "#db2777", description: "Acompañamiento para novios: conocerse, construir una relación sana y prepararse para el matrimonio con principios y valores." },
    { slug: "familia", name: "Orientación familiar", category: "Psicología y familia", icon: "house", color: "#ea580c", description: "Ayuda para familias: crianza, relación entre padres e hijos, adolescentes, límites y convivencia, con principios y valores." },
    { slug: "consulta-legal", name: "Leyes y trámites", category: "Asesoría legal", icon: "scale", color: "#334155", description: "Consultá con abogados sobre leyes, trámites, contratos, herencias y tus derechos. Orientación clara sobre qué hacer y qué pasos seguir." },
    { slug: "derecho-familia", name: "Derecho de familia y divorcios", category: "Asesoría legal", icon: "scale", color: "#9f1239", description: "Divorcio, asistencia alimentaria, régimen de convivencia, tenencia, filiación, bienes gananciales y sucesiones." },
    { slug: "derecho-penal", name: "Derecho penal", category: "Asesoría legal", icon: "gavel", color: "#1e293b", description: "Denuncias, procesos penales, derechos de la víctima y del imputado. Orientación sobre cada etapa del proceso." },
    { slug: "ninez-adolescencia", name: "Niñez y adolescencia", category: "Asesoría legal", icon: "baby", color: "#0891b2", description: "Derechos de niños, niñas y adolescentes: alimentos, guarda, adopción, régimen de relacionamiento y medidas de protección." },
    { slug: "derecho-laboral", name: "Derecho laboral", category: "Asesoría legal", icon: "briefcase", color: "#0f766e", description: "Despidos, liquidaciones, contratos de trabajo, IPS, horas extra y reclamos laborales." },
    { slug: "emprendimiento", name: "Crear tu empresa", category: "Negocios y emprendimiento", icon: "rocket", color: "#d97706", description: "Cómo formalizar tu negocio en Paraguay: tipo de empresa, RUC, permisos, plan de negocios y primeros pasos." },
    { slug: "asesoria-financiera", name: "Asesoría financiera", category: "Negocios y emprendimiento", icon: "trending", color: "#16a34a", description: "Presupuesto, costos, precios, flujo de caja, financiamiento y finanzas de tu negocio o personales." },
    { slug: "administracion", name: "Administración de empresas", category: "Negocios y emprendimiento", icon: "building", color: "#1d4ed8", description: "Gestión, organización, marketing, ventas, personal y estrategia para hacer crecer tu negocio." },
    { slug: "cocina", name: "Cocina", category: "Cocina y gastronomía", icon: "chef", color: "#c2410c", description: "Cocina casera, comida paraguaya e internacional, técnicas básicas y menús para toda la familia." },
    { slug: "reposteria", name: "Repostería y pastelería", category: "Cocina y gastronomía", icon: "cake", color: "#be185d", description: "Tortas, postres, pastelería, decoración y recetas para disfrutar en casa o para vender." },
    { slug: "rotiseria", name: "Rotisería", category: "Cocina y gastronomía", icon: "sandwich", color: "#a16207", description: "Empanadas, chipas, milanesas y minutas: recetas, costos y cómo armar tu propia rotisería." },
    { slug: "maquillaje", name: "Maquillaje", category: "Belleza", icon: "sparkles", color: "#c026d3", description: "Maquillaje social, de novia y para el día a día: técnicas, preparación de la piel y qué productos usar." },
    { slug: "asesoria-belleza", name: "Asesoría de belleza", category: "Belleza", icon: "brush", color: "#9d174d", description: "Cuidado de la piel, rutinas, elección de productos e imagen personal con asesoramiento a tu medida." },
  ];
  const subjects: Record<string, string> = {};
  for (const [i, s] of subjectsData.entries()) {
    const row = await db.subject.create({ data: { ...s, sortOrder: i } });
    subjects[s.slug] = row.id;
  }

  // Fotos de demo (Unsplash) en public/avatars/<parte local del email>.jpg
  const demoAvatar = (email: string) => {
    const file = `${email.split("@")[0]}.jpg`;
    return existsSync(join(process.cwd(), "public", "avatars", file)) ? `/avatars/${file}` : null;
  };
  const mkUser = (name: string, email: string, role: "SUPER_ADMIN" | "FINANCE" | "MODERATOR" | "TEACHER" | "STUDENT") =>
    db.user.create({ data: { name, email, role, passwordHash, emailVerifiedAt: new Date(), avatarUrl: demoAvatar(email) } });

  const admin = await mkUser("Super Admin", "admin@aulalive.com.py", "SUPER_ADMIN");
  await mkUser("Lucía Benítez", "finanzas@aulalive.com.py", "FINANCE");
  await mkUser("Diego Ortiz", "soporte@aulalive.com.py", "MODERATOR");

  const students = await Promise.all([
    mkUser("María González", "maria@demo.com.py", "STUDENT"),
    mkUser("Luis Fernández", "luis@demo.com.py", "STUDENT"),
    mkUser("Ana Martínez", "ana@demo.com.py", "STUDENT"),
    mkUser("Sofía Ramírez", "sofia@demo.com.py", "STUDENT"),
    mkUser("Mateo Giménez", "mateo@demo.com.py", "STUDENT"),
  ]);
  const [maria, luis, ana, sofia, mateo] = students;

  const teachersData = [
    { name: "Carlos Méndez", email: "carlos@demo.com.py", headline: "Profesor de Matemáticas y Física · Ing. Civil (UNA)", city: "Asunción", years: 9, subject: "matematicas", featured: true,
      bio: "Ingeniero civil egresado de la UNA con 9 años preparando alumnos para el ingreso a Ingeniería y Medicina. Explico paso a paso, con ejercicios reales y mucha práctica.",
      education: "Ingeniería Civil — Universidad Nacional de Asunción", levels: "Secundaria, Ingreso universitario, Universidad",
      services: [
        { title: "Matemáticas Avanzadas", subject: "matematicas", level: "Ingreso universitario", price: 150000, dur: 50 },
        { title: "Cálculo I y II", subject: "matematicas", level: "Universidad", price: 180000, dur: 50 },
        { title: "Física para el ingreso", subject: "fisica", level: "Ingreso universitario", price: 150000, dur: 50 },
      ] },
    { name: "Ana López", email: "analopez@demo.com.py", headline: "Licenciada en Matemática · Didáctica para secundaria", city: "San Lorenzo", years: 6, subject: "matematicas", featured: true,
      bio: "Me especializo en alumnos que sienten que 'no son buenos en matemáticas'. Con paciencia y método, todos pueden.", education: "Lic. en Matemática — FACEN UNA", levels: "Primaria, Secundaria",
      services: [{ title: "Matemática para secundaria", subject: "matematicas", level: "Secundaria", price: 110000, dur: 50 }, { title: "Apoyo escolar primaria", subject: "matematicas", level: "Primaria", price: 80000, dur: 50 }] },
    { name: "Juan Pérez", email: "juan@demo.com.py", headline: "Físico · Docente universitario", city: "Asunción", years: 12, subject: "fisica", featured: true,
      bio: "Docente de Física I y II en universidad privada. Clases claras con simulaciones y problemas tipo examen.", education: "Lic. en Física — UNA · Maestría en Educación", levels: "Secundaria, Universidad",
      services: [{ title: "Física universitaria", subject: "fisica", level: "Universidad", price: 170000, dur: 50 }] },
    { name: "Laura Torres", email: "laura@demo.com.py", headline: "Bioquímica · Química general y orgánica", city: "Fernando de la Mora", years: 7, subject: "quimica", featured: true,
      bio: "Bioquímica apasionada por enseñar. Química orgánica sin memorizar: entendiendo los mecanismos.", education: "Bioquímica — UNA", levels: "Secundaria, Universidad",
      services: [{ title: "Química general", subject: "quimica", level: "Secundaria", price: 120000, dur: 50 }, { title: "Química orgánica", subject: "quimica", level: "Universidad", price: 160000, dur: 50 }] },
    { name: "Emily Duarte", email: "emily@demo.com.py", headline: "Profesora de Inglés · Certificación Cambridge C2", city: "Encarnación", years: 8, subject: "ingles", featured: true,
      bio: "Inglés conversacional y preparación para exámenes internacionales (FCE, CAE, IELTS). Clases 100% dinámicas.", education: "Traductorado Público — UNI · CPE C2", levels: "Todos los niveles",
      services: [{ title: "Inglés conversacional", subject: "ingles", level: "Todos los niveles", price: 100000, dur: 50 }, { title: "Preparación IELTS", subject: "ingles", level: "Avanzado", price: 150000, dur: 50 }] },
    { name: "Rodrigo Villalba", email: "rodrigo@demo.com.py", headline: "Desarrollador Full Stack · Python y JavaScript", city: "Ciudad del Este", years: 5, subject: "programacion", featured: true,
      bio: "Desarrollador senior. Aprendé a programar construyendo proyectos reales: web, APIs y automatizaciones.", education: "Ing. Informática — UNE", levels: "Principiante, Intermedio, Avanzado",
      services: [{ title: "Python desde cero", subject: "programacion", level: "Principiante", price: 130000, dur: 50 }, { title: "Desarrollo web con React", subject: "programacion", level: "Intermedio", price: 160000, dur: 50 }] },
    { name: "Gabriela Acosta", email: "gabriela@demo.com.py", headline: "Guitarra y arpa paraguaya", city: "Luque", years: 10, subject: "musica", featured: false,
      bio: "Música egresada del Conservatorio Nacional. Guitarra clásica, popular y arpa paraguaya.", education: "Conservatorio Nacional de Música", levels: "Todos los niveles",
      services: [{ title: "Guitarra para principiantes", subject: "musica", level: "Principiante", price: 90000, dur: 50 }] },
    { name: "Pedro Benítez", email: "pedro@demo.com.py", headline: "Profesor de Biología · Ingreso a Medicina", city: "Asunción", years: 4, subject: "biologia", featured: false, pending: true,
      bio: "Médico residente, preparo alumnos para el ingreso a Medicina.", education: "Medicina — UNA", levels: "Ingreso universitario",
      services: [{ title: "Biología para ingreso a Medicina", subject: "biologia", level: "Ingreso universitario", price: 140000, dur: 50 }] },
  ];

  const teachers: { id: string; userId: string; name: string; serviceIds: string[] }[] = [];
  for (const t of teachersData) {
    const u = await mkUser(t.name, t.email, "TEACHER");
    const slug = t.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "-");
    const profile = await db.teacherProfile.create({
      data: {
        userId: u.id, slug, headline: t.headline, bio: t.bio, city: t.city, education: t.education, levels: t.levels,
        experienceYears: t.years, languages: t.subject === "ingles" ? "Español, Inglés" : "Español, Guaraní",
        status: t.pending ? "SUBMITTED" : "APPROVED", featured: t.featured, minNoticeHours: 2,
        availability: {
          create: t.pending ? [] : [1, 2, 3, 4, 5].flatMap((wd) => [
            { weekday: wd, startMinute: 8 * 60, endMinute: 12 * 60 },
            { weekday: wd, startMinute: 14 * 60, endMinute: 20 * 60 },
          ]).concat([{ weekday: 6, startMinute: 9 * 60, endMinute: 13 * 60 }]),
        },
        bankAccount: t.pending ? undefined : {
          create: { holderName: t.name, holderDoc: String(3_000_000 + Math.floor(Math.random() * 2_000_000)), bank: ["Visión Banco", "Banco Itaú", "Banco Continental", "ueno bank"][teachers.length % 4], accountType: "Caja de ahorro", accountNumber: String(10_000_000 + Math.floor(Math.random() * 80_000_000)), alias: `prof_${slug.split("-")[0]}`, verifiedAt: new Date() },
        },
      },
    });
    const serviceIds: string[] = [];
    for (const s of t.services) {
      const svc = await db.teacherService.create({
        data: { teacherId: profile.id, subjectId: subjects[s.subject], title: s.title, level: s.level, price: s.price, durationMin: s.dur,
          language: t.subject === "ingles" ? "Inglés / Español" : "Español",
          description: `Clase individual en vivo de ${s.title.toLowerCase()} con pizarra digital, ejercicios guiados y material de apoyo.` },
      });
      serviceIds.push(svc.id);
    }
    teachers.push({ id: profile.id, userId: u.id, name: t.name, serviceIds });
  }
  const carlos = teachers[0];

  // Servicios grupales
  const groupSvc = await db.teacherService.create({
    data: { teacherId: carlos.id, subjectId: subjects.matematicas, title: "Taller grupal: Ingreso a Ingeniería", modality: "GROUP", priceUnit: "PER_PARTICIPANT", price: 75000, durationMin: 50, maxSeats: 8, minSeats: 3, level: "Ingreso universitario", description: "Resolución de exámenes de ingreso anteriores en grupo reducido." },
  });
  const englishGroup = await db.teacherService.create({
    data: { teacherId: teachers[4].id, subjectId: subjects.ingles, title: "Club de conversación en inglés", modality: "GROUP", priceUnit: "PER_PARTICIPANT", price: 50000, durationMin: 50, maxSeats: 6, minSeats: 2, level: "Intermedio", language: "Inglés", description: "Practicá speaking con otros alumnos sobre temas actuales." },
  });

  const settings = { commissionPct: 20 };
  let ref = 1000;

  /** Crea una reserva pagada (y opcionalmente completada y liberada) con todos sus asientos contables. */
  async function paidBooking(o: { teacher: (typeof teachers)[number]; serviceIdx?: number; serviceId?: string; students: { id: string }[]; start: Date; durationMin: number; price: number; title: string; status: "CONFIRMED" | "COMPLETED"; released?: boolean; group?: boolean; maxSeats?: number; method?: "QR" | "CARD" }) {
    return db.$transaction(async (tx) => {
      const end = new Date(o.start.getTime() + o.durationMin * 60000);
      const b = await tx.booking.create({
        data: {
          teacherId: o.teacher.id, serviceId: o.serviceId ?? o.teacher.serviceIds[o.serviceIdx ?? 0], modality: o.group ? "GROUP" : "INDIVIDUAL",
          title: o.title, startAt: o.start, endAt: end, price: o.price, maxSeats: o.maxSeats ?? 1, status: o.status,
          slotKey: o.status === "CONFIRMED" ? `${o.teacher.id}|${o.start.toISOString()}` : null,
          completedAt: o.status === "COMPLETED" ? end : null,
          releaseAt: o.status === "COMPLETED" ? new Date(end.getTime() + 48 * H) : null,
          fundsReleasedAt: o.released ? new Date(end.getTime() + 48 * H) : null,
          enrollmentClosesAt: o.group ? new Date(o.start.getTime() - 2 * H) : null,
          history: { create: [{ toStatus: "PENDING_PAYMENT", reason: "Checkout iniciado" }, { fromStatus: "PENDING_PAYMENT", toStatus: "CONFIRMED", reason: "Pago confirmado por webhook" }, ...(o.status === "COMPLETED" ? [{ fromStatus: "CONFIRMED" as const, toStatus: "COMPLETED" as const, reason: "Clase finalizada" }] : [])] },
        },
      });
      for (const s of o.students) {
        await tx.bookingAttendee.create({ data: { bookingId: b.id, studentId: s.id, status: "PAID", attended: o.status === "COMPLETED" } });
        const paidAt = new Date(Math.min(o.start.getTime() - 3 * 24 * H, Date.now() - 2 * H));
        const order = await tx.paymentOrder.create({ data: { bookingId: b.id, studentId: s.id, amount: o.price, status: "PAID", method: o.method ?? (ref % 3 === 0 ? "QR" : "CARD"), providerRef: `AL-SEED-${ref++}`, paidAt, createdAt: paidAt } });
        await journal(tx, "PAYMENT", [{ account: "EXTERNAL", amount: -o.price }, { account: "ESCROW", amount: o.price }], { bookingId: b.id, paymentOrderId: order.id, memo: `Pago ${order.method} ${order.providerRef}`, at: paidAt });
      }
      if (o.status === "COMPLETED") {
        const gross = o.price * o.students.length;
        const commission = Math.round((gross * settings.commissionPct) / 100);
        await journal(tx, "CLASS_SETTLEMENT", [{ account: "ESCROW", amount: -gross }, { account: "TEACHER_PENDING", amount: gross - commission, teacherId: o.teacher.id }, { account: "PLATFORM_REVENUE", amount: commission }], { bookingId: b.id, memo: `${o.title} · 80/20`, at: end });
        if (o.released) {
          await journal(tx, "RELEASE", [{ account: "TEACHER_PENDING", amount: -(gross - commission), teacherId: o.teacher.id }, { account: "TEACHER_AVAILABLE", amount: gross - commission, teacherId: o.teacher.id }], { bookingId: b.id, memo: "Liberación de saldo tras período de seguridad", at: new Date(end.getTime() + 48 * H) });
        }
      }
      return b;
    });
  }

  console.log("Creando historial de clases y pagos…");
  // Historial: 5 meses de clases completadas para métricas del panel admin
  const pool = [maria, luis, ana, sofia, mateo];
  let k = 0;
  for (let daysAgo = 150; daysAgo >= 4; daysAgo -= 3) {
    const t = teachers[k % 7];
    const sIdx = k % t.serviceIds.length;
    const svc = teachersData[k % 7].services[sIdx];
    await paidBooking({ teacher: t, serviceIdx: sIdx, students: [pool[k % 5]], start: at(-daysAgo, 9 + (k % 8)), durationMin: svc.dur, price: svc.price, title: svc.title, status: "COMPLETED", released: true });
    if (daysAgo < 90 && k % 2 === 0) {
      const t2 = teachers[(k + 3) % 7];
      const svc2 = teachersData[(k + 3) % 7].services[0];
      await paidBooking({ teacher: t2, serviceIdx: 0, students: [pool[(k + 2) % 5]], start: at(-daysAgo, 15 + (k % 4)), durationMin: svc2.dur, price: svc2.price, title: svc2.title, status: "COMPLETED", released: true });
    }
    k++;
  }
  // Completada recientemente (saldo pendiente para Carlos)
  await paidBooking({ teacher: carlos, serviceIdx: 0, students: [maria], start: at(-1, 18), durationMin: 50, price: 150000, title: "Matemáticas Avanzadas", status: "COMPLETED", released: false });

  // Próximas clases confirmadas
  const nowLocalHour = new Date(Date.now() - 3 * H).getUTCHours();
  const liveStart = new Date(Math.floor(Date.now() / (30 * 60000)) * 30 * 60000); // clase "en vivo" ahora mismo
  const live = await paidBooking({ teacher: carlos, serviceIdx: 0, students: [maria], start: liveStart, durationMin: 50, price: 150000, title: "Matemáticas Avanzadas", status: "CONFIRMED" });
  await paidBooking({ teacher: carlos, serviceIdx: 2, students: [luis], start: at(1, 14), durationMin: 50, price: 150000, title: "Física para el ingreso", status: "CONFIRMED" });
  await paidBooking({ teacher: teachers[4], serviceIdx: 0, students: [maria], start: at(2, 18), durationMin: 50, price: 100000, title: "Inglés conversacional", status: "CONFIRMED" });
  await paidBooking({ teacher: teachers[3], serviceIdx: 0, students: [maria], start: at(4, 10), durationMin: 50, price: 120000, title: "Química general", status: "CONFIRMED" });
  await paidBooking({ teacher: teachers[1], serviceIdx: 0, students: [ana], start: at(1, 9), durationMin: 50, price: 110000, title: "Matemática para secundaria", status: "CONFIRMED" });
  // Clases grupales abiertas
  await paidBooking({ teacher: carlos, serviceId: groupSvc.id, students: [luis, sofia, mateo], start: at(3, 19), durationMin: 50, price: 75000, title: groupSvc.title, status: "CONFIRMED", group: true, maxSeats: 8 });
  await paidBooking({ teacher: teachers[4], serviceId: englishGroup.id, students: [ana], start: at(5, 17), durationMin: 50, price: 50000, title: englishGroup.title, status: "CONFIRMED", group: true, maxSeats: 6 });

  // Reseñas
  const comments = ["Excelente profe, explica muy claro.", "Muy paciente y puntual. ¡Recomendado!", "Gracias a sus clases aprobé el ingreso.", "Las clases son dinámicas y entretenidas.", "Muy buena metodología, aprendí un montón."];
  const completed = await db.booking.findMany({ where: { status: "COMPLETED" }, include: { attendees: true }, take: 60 });
  for (const [i, b] of completed.entries()) {
    if (i % 2) continue;
    await db.review.create({ data: { teacherId: b.teacherId, studentId: b.attendees[0].studentId, bookingId: b.id, rating: i % 7 === 0 ? 4 : 5, comment: comments[i % comments.length], createdAt: b.endAt } });
  }
  for (const t of teachers) {
    const agg = await db.review.aggregate({ where: { teacherId: t.id }, _avg: { rating: true }, _count: true });
    await db.teacherProfile.update({ where: { id: t.id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
  }

  console.log("Creando retiros…");
  // Retiro pagado (con comprobante) y retiro solicitado pendiente de Carlos
  /** Retira una fracción del saldo disponible real (redondeada a Gs. 10.000), para no dejar saldos negativos. */
  async function withdrawal(t: (typeof teachers)[number], share: number, paid: boolean, daysAgo: number) {
    const avail = await db.ledgerEntry.aggregate({ where: { teacherId: t.id, account: "TEACHER_AVAILABLE" }, _sum: { amount: true } });
    const amount = Math.floor(((avail._sum.amount ?? 0) * share) / 10000) * 10000;
    if (amount < 50000) return;
    await db.$transaction(async (tx) => {
      const bank = await tx.bankAccount.findUniqueOrThrow({ where: { teacherId: t.id } });
      const w = await tx.withdrawal.create({
        data: {
          teacherId: t.id, amount, status: paid ? "PAID" : "REQUESTED",
          bankSnapshot: { holderName: bank.holderName, holderDoc: bank.holderDoc, bank: bank.bank, accountNumber: bank.accountNumber, alias: bank.alias, accountType: bank.accountType, verifiedAt: bank.verifiedAt ? bank.verifiedAt.toISOString() : null },
          createdAt: new Date(Date.now() - daysAgo * 24 * H),
          ...(paid ? { approvedById: admin.id, approvedAt: new Date(Date.now() - (daysAgo - 1) * 24 * H), transferBank: bank.bank, transferRef: `TRF-${Math.floor(Math.random() * 900000 + 100000)}`, transferDate: new Date(Date.now() - (daysAgo - 1) * 24 * H), receiptNote: "Transferencia SIPAP confirmada", paidById: admin.id, paidAt: new Date(Date.now() - (daysAgo - 1) * 24 * H) } : {}),
        },
      });
      await journal(tx, "WITHDRAWAL_REQUEST", [{ account: "TEACHER_AVAILABLE", amount: -amount, teacherId: t.id }, { account: "TEACHER_REQUESTED", amount, teacherId: t.id }], { withdrawalId: w.id, memo: "Solicitud de retiro", at: w.createdAt });
      if (paid) await journal(tx, "WITHDRAWAL_PAID", [{ account: "TEACHER_REQUESTED", amount: -amount, teacherId: t.id }, { account: "EXTERNAL", amount }], { withdrawalId: w.id, memo: `Transferencia ${w.transferRef}`, at: w.paidAt! });
    });
  }
  await withdrawal(carlos, 0.5, true, 20);
  await withdrawal(carlos, 0.4, false, 1);
  await withdrawal(teachers[4], 0.5, false, 2);
  await withdrawal(teachers[3], 0.6, true, 10);

  // Notificaciones
  await db.notification.createMany({
    data: [
      { userId: maria.id, title: "¡Tu clase empieza pronto!", body: "Matemáticas Avanzadas con Carlos Méndez", link: `/aula/${live.id}` },
      { userId: carlos.userId, title: "Nueva reserva", body: "Luis Fernández reservó Física para el ingreso", link: "/panel/profesor/clases" },
      { userId: admin.id, title: "Nuevo profesor registrado", body: "Pedro Benítez envió su perfil para revisión", link: "/panel/admin/profesores" },
      { userId: admin.id, title: "Solicitud de retiro", body: "Carlos Méndez solicitó Gs. 500.000", link: "/panel/admin/retiros" },
    ],
  });
  // Cada profesor queda con las materias de sus servicios
  await db.$executeRaw`INSERT INTO "_TeacherSubjects" ("A", "B") SELECT DISTINCT "subjectId", "teacherId" FROM "TeacherService" ON CONFLICT DO NOTHING`;

  await db.auditLog.create({ data: { actorId: admin.id, action: "seed", entity: "system", data: { note: "Datos de demostración cargados" } } });

  console.log(`\n✔ Datos cargados. Aula en vivo de prueba: /aula/${live.id}`);
  console.log(`  Contraseña de todas las cuentas: ${PASSWORD}`);
  console.log(`  (hora local de referencia ${nowLocalHour}:00)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
