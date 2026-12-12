import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";

export const metadata: Metadata = { title: "Preguntas frecuentes" };

const FAQ = [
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
      {FAQ.map(([q, a]) => (
        <div key={q}>
          <h2>{q}</h2>
          <p>{a}</p>
        </div>
      ))}
    </InfoPage>
  );
}
