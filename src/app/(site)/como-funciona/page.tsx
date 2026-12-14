import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";
import { ModalityCompare } from "@/components/modality-compare";

export const metadata: Metadata = {
  title: "Cómo funciona",
  description: "Así funciona AulaLive: elegí un profesor verificado, reservá un horario, pagá con QR o tarjeta en guaraníes y entrá al aula virtual en vivo desde tu celular o computadora.",
  keywords: ["cómo funcionan las clases online","reservar clase particular online","aula virtual en vivo","pagar clase con QR Paraguay"],
  alternates: { canonical: "/como-funciona" },
  openGraph: { ...OG_BASE, url: "/como-funciona", title: "Cómo funciona · AulaLive", description: "Así funciona AulaLive: elegí un profesor verificado, reservá un horario, pagá con QR o tarjeta en guaraníes y entrá al aula virtual en vivo desde tu celular o computadora." },
};

export default function Page() {
  return (
    <InfoPage
      title="¿Cómo funciona AulaLive?"
      subtitle="Encontrá un profesor, elegí horario, pagá seguro y entrá al aula en vivo."
      after={
        <section>
          <h2 className="mb-5 text-2xl font-bold text-navy-900">¿Clase individual o grupal?</h2>
          <ModalityCompare />
        </section>
      }
    >
      <h2>Para alumnos</h2>
      <ol className="space-y-2">
        <li><b>Buscá</b> profesores por materia, nivel, precio, idioma y calificación.</li>
        <li><b>Elegí clase individual o grupal</b> y un horario disponible: el turno queda reservado por 10 minutos mientras pagás.</li>
        <li><b>Pagá por adelantado con QR o tarjeta</b> (desde Gs. 30.000 la clase individual; la grupal es 50% más barata). La reserva se confirma cuando la pasarela valida el pago en nuestro servidor.</li>
        <li><b>Entrá al aula virtual</b> 15 minutos antes y sé puntual: la clase dura 50 minutos, con video, audio, chat, pizarra colaborativa y pantalla compartida.</li>
        <li><b>Dejá tu reseña</b> al terminar y accedé a tus materiales e historial.</li>
      </ol>
      <h2>Para profesores</h2>
      <ol className="space-y-2">
        <li><b>Registrate</b> y completá tu perfil, formación y datos bancarios.</li>
        <li>Nuestro equipo <b>revisa y aprueba</b> tu perfil.</li>
        <li><b>Publicá</b> tus materias y tu precio por clase de 50 minutos (mínimo Gs. 30.000). Tus clases grupales se cobran al 50% por alumno, pero conectás a varios alumnos en el mismo horario y ganás más.</li>
        <li><b>Armá tu agenda:</b> horarios individuales cada semana y, si querés, horarios grupales (por ejemplo, uno por semana). Entre clase y clase tenés 10 minutos de receso.</li>
        <li><b>Dictá tus clases</b> en el aula virtual y marcá la clase como finalizada.</li>
        <li>Recibís el <b>80% de cada clase</b>; AulaLive retiene el 20% y a cambio te consigue alumnos, te promociona y cobra por vos. Luego del período de seguridad, el saldo pasa a disponible y podés <b>solicitar el retiro</b> a tu cuenta bancaria.</li>
      </ol>
      <div className="pt-4"><Link href="/registro-alumno" className="btn btn-primary">Empezar ahora</Link></div>
    </InfoPage>
  );
}
