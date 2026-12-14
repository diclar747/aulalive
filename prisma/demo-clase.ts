/* Crea una clase individual pagada y confirmada que empieza AHORA, para probar el aula en vivo.
   Uso: npm run demo:clase                     (María ↔ Carlos)
        npm run demo:clase -- alumno@x profe@y  (otros usuarios)
   Solo para desarrollo/pruebas. */
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "crypto";

const db = new PrismaClient();

async function main() {
  const [studentEmail = "maria@demo.com.py", teacherEmail = "carlos@demo.com.py"] = process.argv.slice(2);
  const student = await db.user.findUnique({ where: { email: studentEmail } });
  const teacherUser = await db.user.findUnique({ where: { email: teacherEmail }, include: { teacher: { include: { services: { where: { active: true, modality: "INDIVIDUAL" } } } } } });
  if (!student || student.role !== "STUDENT") throw new Error(`No existe el alumno ${studentEmail}`);
  const teacher = teacherUser?.teacher;
  if (!teacher || teacher.status !== "APPROVED") throw new Error(`No existe un profesor aprobado ${teacherEmail}`);
  const service = teacher.services[0];
  if (!service) throw new Error("El profesor no tiene servicios individuales activos");

  // Inicio: ahora redondeado a 5 minutos; duración 50 min
  const startAt = new Date(Math.floor(Date.now() / 300_000) * 300_000);
  const endAt = new Date(startAt.getTime() + 50 * 60_000);

  // Libera turnos activos del profesor que se superpongan (solo datos de prueba)
  const overlapping = await db.booking.findMany({
    where: { teacherId: teacher.id, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "IN_PROGRESS"] }, startAt: { lt: endAt }, endAt: { gt: startAt } },
  });
  for (const b of overlapping) {
    const att = await db.bookingAttendee.findFirst({ where: { bookingId: b.id, studentId: student.id, status: "PAID" } });
    if (att) {
      console.log(`\nYa existe una clase en curso: http://localhost:3000/aula/${b.id}`);
      return;
    }
  }

  const booking = await db.$transaction(async (tx) => {
    const b = await tx.booking.create({
      data: {
        teacherId: teacher.id, serviceId: service.id, modality: "INDIVIDUAL", title: service.title,
        startAt, endAt, price: service.price, status: "CONFIRMED",
        slotKey: overlapping.length ? null : `${teacher.id}|${startAt.toISOString()}`,
        attendees: { create: { studentId: student.id, status: "PAID" } },
        history: { create: [{ toStatus: "PENDING_PAYMENT", reason: "Clase de prueba" }, { fromStatus: "PENDING_PAYMENT", toStatus: "CONFIRMED", reason: "Pago de prueba confirmado" }] },
      },
    });
    const order = await tx.paymentOrder.create({
      data: { bookingId: b.id, studentId: student.id, amount: service.price, status: "PAID", method: "QR", providerRef: `AL-DEMO-${randomUUID()}`, paidAt: new Date() },
    });
    const journalId = randomUUID();
    await tx.ledgerEntry.createMany({
      data: [
        { journalId, journalType: "PAYMENT", account: "EXTERNAL", amount: -service.price, bookingId: b.id, paymentOrderId: order.id, memo: "Pago de prueba" },
        { journalId, journalType: "PAYMENT", account: "ESCROW", amount: service.price, bookingId: b.id, paymentOrderId: order.id, memo: "Pago de prueba" },
      ],
    });
    await tx.notification.createMany({
      data: [
        { userId: student.id, title: "¡Tu clase empieza ahora!", body: `${service.title} con ${teacherUser!.name}`, link: `/aula/${b.id}` },
        { userId: teacherUser!.id, title: "Clase en curso", body: `${service.title} con ${student.name}`, link: `/aula/${b.id}` },
      ],
    });
    return b;
  });

  console.log(`\n✔ Clase creada: "${service.title}" — ${student.name} con ${teacherUser!.name}`);
  console.log(`  Aula: http://localhost:3000/aula/${booking.id}`);
}

main()
  .catch((e) => {
    console.error("✖", e.message);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
