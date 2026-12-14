import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";
import { OG_BASE } from "@/lib/seo";
import { gs } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { BREAK_MINUTES, CLASS_MINUTES, GROUP_DISCOUNT_PCT, MIN_CLASS_PRICE, MIN_GROUP_SEAT_PRICE } from "@/lib/pricing";

const DESCRIPTION =
  "Políticas del servicio de AulaLive: clases y consultas de 50 minutos, precios desde Gs. 30.000, clases grupales 50% más económicas, pago por adelantado, puntualidad, cancelaciones, reembolsos y comisión del profesor.";

export const metadata: Metadata = {
  title: "Políticas del servicio",
  description: DESCRIPTION,
  keywords: ["políticas AulaLive", "cuánto dura una clase online", "precio clase particular Paraguay", "clases grupales más baratas", "cancelar clase reembolso"],
  alternates: { canonical: "/politicas" },
  openGraph: { ...OG_BASE, url: "/politicas", title: "Políticas del servicio · AulaLive", description: DESCRIPTION },
};
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await getSettings();
  const teacherPct = 100 - s.commissionPct;
  const example = 50_000;
  return (
    <InfoPage title="Políticas del servicio" subtitle="Cómo funcionan las clases, los pagos y los horarios en AulaLive. Leelas antes de reservar o de publicar tus clases.">
      <h2>1. Duración de cada clase: {CLASS_MINUTES} minutos</h2>
      <ul>
        <li>Cada clase dura <b>{CLASS_MINUTES} minutos</b>, no una hora completa. Lo que pagás es un servicio de {CLASS_MINUTES} minutos de clase en vivo.</li>
        <li>
          Entre una clase y la siguiente el profesor tiene <b>{BREAK_MINUTES} minutos de receso</b> para cerrar la sesión, descansar y preparar el aula del próximo
          alumno. Por eso los turnos empiezan cada hora (08:00, 09:00, 10:00…).
        </li>
        <li>La clase termina a la hora programada, aunque haya empezado tarde.</li>
      </ul>

      <h2>2. Precios</h2>
      <ul>
        <li>Cada profesor fija su precio en guaraníes. El mínimo de una clase individual es <b>{gs(MIN_CLASS_PRICE)}</b>, en todas las materias.</li>
        <li>
          En las <b>clases grupales</b> cada alumno paga el <b>{100 - GROUP_DISCOUNT_PCT}% del precio individual</b> del profesor (desde{" "}
          {gs(MIN_GROUP_SEAT_PRICE)} por alumno). Ejemplo: si la clase individual cuesta {gs(example)}, en la grupal cada alumno paga{" "}
          {gs((example * (100 - GROUP_DISCOUNT_PCT)) / 100)}.
        </li>
        <li>No hay suscripción ni costo de inscripción: pagás solo las clases que tomás.</li>
        <li>Si el profesor cambia su precio, el cambio aplica solo a reservas nuevas. Las clases ya pagadas conservan su precio.</li>
      </ul>

      <h2>3. Clase individual o grupal</h2>
      <p>
        <b>Individual (recomendada):</b> la atención del profesor es 100% para vos. Se adapta a tu ritmo, a tus dudas y a tu forma de aprender, por eso cuesta un poco
        más y es la opción con la que más se avanza. Cuando reservás un turno individual, ese horario queda solo para vos.
      </p>
      <p>
        <b>Grupal:</b> el profesor publica un horario y se inscriben varios alumnos hasta completar el cupo. Todos entran con el <b>mismo enlace</b> al aula. Es{" "}
        {GROUP_DISCOUNT_PCT}% más económica, pero la atención se reparte: cada alumno aprende de forma distinta, algunos van más lento y otros más avanzados. Es ideal
        para repasar, practicar o talleres. Si necesitás nivelarte o preparar un examen, te recomendamos la clase individual.
      </p>

      <h2>Consultas con profesionales</h2>
      <p>
        Las consultas de psicología, pareja, noviazgo, familia, asesoría legal y negocios siguen las mismas reglas: duran {CLASS_MINUTES} minutos, se pagan por
        adelantado y hay que ser puntual. Además:
      </p>
      <ul>
        <li>Solo publicamos profesionales que nos envían su título y, cuando corresponde, su matrícula profesional.</li>
        <li>La consulta es privada: no se graba y solo entran vos y el profesional (o tu pareja o familia, si la reservaron juntos).</li>
        <li>
          Las consultas de psicología y familia se basan en principios y valores. <b>No son un servicio de emergencias</b>: si vos o alguien cercano está en peligro,
          llamá al 911 o acudí a la guardia del hospital más cercano.
        </li>
        <li>La consulta legal es orientación. Si necesitás que un abogado te represente en un juicio, ese servicio es aparte y no está incluido en la consulta.</li>
        <li>En las consultas de negocios y finanzas te asesoran para que decidas mejor; las decisiones e inversiones finales son tuyas.</li>
      </ul>

      <h2>4. Reservas y pago por adelantado</h2>
      <ul>
        <li>Todas las clases se <b>pagan por adelantado</b>, con QR o tarjeta. Una clase sin pagar no queda reservada.</li>
        <li>Al elegir un horario, lo guardamos por <b>{s.holdMinutes} minutos</b> mientras pagás. Si el pago no se completa, el horario se libera para otros alumnos.</li>
        <li>La reserva se confirma cuando la pasarela de pagos nos avisa que el pago fue aprobado. Te llega la confirmación al panel y como notificación.</li>
        <li>
          En las clases grupales reservás un cupo. La inscripción cierra 2 horas antes del inicio. Si al cierre no se llegó al mínimo de alumnos, el profesor puede
          cancelar la clase y se te devuelve el 100%.
        </li>
      </ul>

      <h2>5. Puntualidad</h2>
      <ul>
        <li>El aula virtual se habilita <b>{s.classroomEarlyMinutes} minutos antes</b> del inicio. Entrá con tiempo para probar tu cámara, micrófono y conexión.</li>
        <li>Alumnos y profesores deben estar conectados a la hora en punto. Te enviamos un recordatorio 10 minutos antes de cada clase.</li>
        <li>Si el alumno llega tarde, la clase igual termina a la hora programada. Si el alumno no se presenta, la clase se considera dictada.</li>
        <li>
          Si el profesor no se presenta en los primeros 15 minutos, escribinos desde <Link href="/contacto">Contacto</Link>: revisamos el caso y te devolvemos el 100%.
        </li>
      </ul>

      <h2>6. Cancelaciones y reembolsos</h2>
      <ul>
        <li>El alumno puede cancelar una clase individual desde su panel con al menos <b>24 horas</b> de anticipación, y se le devuelve el pago.</li>
        <li>Con menos de 24 horas no se puede cancelar, porque el profesor ya reservó ese horario para vos.</li>
        <li>Para cancelar un cupo en una clase grupal, escribinos a soporte.</li>
        <li>Si el profesor cancela una clase, el alumno recibe el reembolso total.</li>
      </ul>

      <h2>7. Para profesores: cuánto ganás</h2>
      <ul>
        <li>
          Recibís el <b>{teacherPct}% de cada clase</b>. AulaLive retiene el {s.commissionPct}%: a cambio te conseguimos alumnos, te promocionamos en la web y en
          buscadores, cobramos por vos, te damos el aula virtual con pizarra y chat, y te brindamos soporte.
        </li>
        <li>
          Ejemplo: una clase individual de {gs(example)} te deja {gs((example * teacherPct) / 100)}. En una grupal con 6 alumnos a{" "}
          {gs((example * (100 - GROUP_DISCOUNT_PCT)) / 100)} cada uno, ganás {gs((((example * (100 - GROUP_DISCOUNT_PCT)) / 100) * 6 * teacherPct) / 100)} en los mismos{" "}
          {CLASS_MINUTES} minutos.
        </li>
        <li>
          Vos definís tu precio (mínimo {gs(MIN_CLASS_PRICE)}), tus horarios individuales y tus horarios grupales, por ejemplo un grupo por semana y el resto de la
          semana individual.
        </li>
        <li>
          Al terminar, marcá la clase como finalizada. El saldo queda pendiente {s.releaseHours} horas por seguridad y después podés retirarlo a tu cuenta bancaria
          (retiro mínimo {gs(s.minWithdrawal)}).
        </li>
        <li>Respetá la duración de {CLASS_MINUTES} minutos y la puntualidad: son parte de tu calificación.</li>
      </ul>

      <h2>8. Conducta</h2>
      <ul>
        <li>Se prohíbe el contenido ofensivo, el acoso y compartir datos de contacto para contratar clases por fuera de la plataforma.</li>
        <li>Las clases no se graban. Lo que se comparte en el chat (fotos, PDF, audios) queda disponible para los participantes.</li>
      </ul>

      <p className="pt-2 text-xs text-slate-400">
        Estas políticas complementan los <Link href="/terminos">Términos y condiciones</Link> y la <Link href="/privacidad">Política de privacidad</Link>.
      </p>
    </InfoPage>
  );
}
