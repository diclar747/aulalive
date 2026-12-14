import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";
import { ldJson, OG_BASE } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Preguntas frecuentes",
  description: "Respuestas sobre las clases online de AulaLive: pagos con QR y tarjeta, reservas, cancelaciones, reembolsos, aula virtual, notificaciones y cómo cobrar como profesor en Paraguay.",
  keywords: ["preguntas frecuentes clases online", "cómo pagar clase online Paraguay", "cancelar clase reembolso", "cobrar como profesor online"],
  alternates: { canonical: "/preguntas-frecuentes" },
  openGraph: { ...OG_BASE, url: "/preguntas-frecuentes", title: "Preguntas frecuentes · AulaLive" },
};

const FAQ = [
  ["¿Cuánto dura una clase?", "50 minutos. Entre una clase y la siguiente el profesor tiene 10 minutos de receso, por eso los turnos empiezan cada hora."],
  ["¿Cuánto cuesta una clase?", "Cada profesor fija su precio, desde Gs. 30.000 por clase individual. En las clases grupales cada alumno paga el 50% del precio individual."],
  ["¿Me conviene una clase individual o grupal?", "La individual es la que recomendamos: la atención del profesor es 100% para vos y se adapta a tu ritmo. La grupal es 50% más económica y todos entran con el mismo enlace, pero la atención se reparte entre alumnos que aprenden a ritmos distintos."],
  ["¿Tengo que pagar por adelantado?", "Sí. La clase queda reservada recién cuando el pago se aprueba. Mientras pagás, el horario queda guardado por 10 minutos."],
  ["¿Qué medios de pago aceptan?", "Tarjetas de crédito y débito, y pagos QR desde la app de tu banco o billetera. AulaLive nunca almacena los datos de tu tarjeta."],
  ["¿Cuándo se confirma mi reserva?", "Cuando la pasarela de pagos nos notifica que el pago fue aprobado. Mientras tanto, el horario queda retenido por 10 minutos."],
  ["¿Puedo cancelar una clase?", "Sí, con al menos 24 horas de anticipación desde tu panel. Se registra el reembolso correspondiente."],
  ["¿Qué necesito para el aula virtual?", "Un navegador moderno (Chrome, Edge, Firefox o Safari), cámara, micrófono y buena conexión a internet."],
  ["¿Las clases se graban?", "No por defecto. La grabación solo se habilitará con aviso y consentimiento de todos los participantes."],
  ["¿Cómo cobran los profesores?", "El profesor recibe el 80% de cada clase completada. Tras el período de seguridad, el saldo queda disponible y puede solicitar una transferencia a su cuenta bancaria."],
  ["¿Cuál es el retiro mínimo?", "Gs. 50.000 (configurable por la plataforma)."],
  ["¿Hay clases para menores de edad?", "Sí, con consentimiento del adulto responsable, que debe crear y administrar la cuenta."],
];

export default function Page() {
  return (
    <InfoPage title="Preguntas frecuentes">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }),
        }}
      />
      {FAQ.map(([q, a]) => (
        <div key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </div>
      ))}
    </InfoPage>
  );
}
