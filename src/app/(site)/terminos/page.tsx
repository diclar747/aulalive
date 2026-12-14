import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Términos y condiciones de uso de AulaLive, la plataforma de clases particulares online en vivo de Paraguay.",
  alternates: { canonical: "/terminos" },
  openGraph: { ...OG_BASE, url: "/terminos", title: "Términos y condiciones · AulaLive", description: "Términos y condiciones de uso de AulaLive, la plataforma de clases particulares online en vivo de Paraguay." },
};

export default function Page() {
  return (
    <InfoPage title="Términos y condiciones" subtitle="Borrador base — debe ser revisado por asesoría legal antes del lanzamiento.">
      <h2>1. Objeto</h2>
      <p>AulaLive es un marketplace que conecta alumnos con profesores independientes para clases en vivo. AulaLive intermedia la contratación, procesa el pago y acredita al profesor su participación.</p>
      <h2>2. Pagos y comisión</h2>
      <p>Las clases duran 50 minutos y se pagan por adelantado. El precio mínimo de una clase individual es Gs. 30.000; en las clases grupales cada alumno paga el 50% del precio individual del profesor. El detalle está en las <Link href="/politicas">Políticas del servicio</Link>.</p>
      <p>Los precios se expresan en guaraníes (PYG). AulaLive retiene una comisión del 20% del importe de cada clase; el 80% restante corresponde al profesor, sujeto a las reglas de finalización, reclamos y liberación de fondos.</p>
      <h2>3. Cancelaciones y reembolsos</h2>
      <p>El alumno puede cancelar con al menos 24 horas de anticipación. Las cancelaciones del profesor generan el reembolso total al alumno.</p>
      <h2>4. Conducta en el aula</h2>
      <p>Se prohíbe el contenido ofensivo, el acoso y compartir datos de contacto para contratar por fuera de la plataforma.</p>
      <h2>5. Grabaciones</h2>
      <p>Las clases no se graban por defecto. Cualquier grabación requiere aviso y consentimiento previo.</p>
    </InfoPage>
  );
}
