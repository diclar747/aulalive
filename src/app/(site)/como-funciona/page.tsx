import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";

export const metadata: Metadata = {
  title: "Cómo funciona",
  description: "Así funciona AulaLive: elegí un profesor verificado, reservá un horario, pagá con QR o tarjeta en guaraníes y entrá al aula virtual en vivo desde tu celular o computadora.",
  keywords: ["cómo funcionan las clases online","reservar clase particular online","aula virtual en vivo","pagar clase con QR Paraguay"],
  alternates: { canonical: "/como-funciona" },
  openGraph: { ...OG_BASE, url: "/como-funciona", title: "Cómo funciona · AulaLive", description: "Así funciona AulaLive: elegí un profesor verificado, reservá un horario, pagá con QR o tarjeta en guaraníes y entrá al aula virtual en vivo desde tu celular o computadora." },
};

export default function Page() {
  return (
    <InfoPage title="¿Cómo funciona AulaLive?" subtitle="Encontrá un profesor, elegí horario, pagá seguro y entrá al aula en vivo.">
      <h2>Para alumnos</h2>
      <ol className="space-y-2">
        <li><b>Buscá</b> profesores por materia, nivel, precio, idioma y calificación.</li>
        <li><b>Elegí un horario</b> disponible: el turno queda reservado por 10 minutos mientras pagás.</li>
        <li><b>Pagá con QR o tarjeta.</b> La reserva se confirma cuando la pasarela valida el pago en nuestro servidor.</li>
        <li><b>Entrá al aula virtual</b> 15 minutos antes: video, audio, chat, pizarra colaborativa y pantalla compartida.</li>
        <li><b>Dejá tu reseña</b> al terminar y accedé a tus materiales e historial.</li>
      </ol>
      <h2>Para profesores</h2>
      <ol className="space-y-2">
        <li><b>Registrate</b> y completá tu perfil, formación y datos bancarios.</li>
        <li>Nuestro equipo <b>revisa y aprueba</b> tu perfil.</li>
        <li><b>Publicá</b> tus materias, tarifas (por clase, hora o participante) y disponibilidad semanal.</li>
        <li><b>Dictá tus clases</b> en el aula virtual y marcá la clase como finalizada.</li>
        <li>Recibís el <b>80% de cada clase</b>. Luego del período de seguridad, el saldo pasa a disponible y podés <b>solicitar el retiro</b> a tu cuenta bancaria.</li>
      </ol>
      <div className="pt-4"><Link href="/registro-alumno" className="btn btn-primary">Empezar ahora</Link></div>
    </InfoPage>
  );
}
