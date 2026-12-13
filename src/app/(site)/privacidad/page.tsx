import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { InfoPage } from "@/components/info-page";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Cómo AulaLive protege tus datos personales y de pago en la plataforma de clases online.",
  alternates: { canonical: "/privacidad" },
  openGraph: { ...OG_BASE, url: "/privacidad", title: "Política de privacidad · AulaLive", description: "Cómo AulaLive protege tus datos personales y de pago en la plataforma de clases online." },
};

export default function Page() {
  return (
    <InfoPage title="Política de privacidad" subtitle="Borrador base — debe ser revisado por asesoría legal antes del lanzamiento.">
      <h2>Datos que recopilamos</h2>
      <p>Solo los necesarios: nombre, correo, teléfono, y en el caso de profesores, formación, documentos y datos bancarios para transferencias.</p>
      <h2>Cómo los protegemos</h2>
      <ul>
        <li>Contraseñas cifradas con Argon2id.</li>
        <li>Documentos y datos bancarios con acceso restringido y registro de auditoría.</li>
        <li>No almacenamos números de tarjeta ni CVV: los procesa la pasarela certificada.</li>
      </ul>
      <h2>Tus derechos</h2>
      <p>Podés solicitar acceso, rectificación o eliminación de tus datos escribiendo a privacidad@aulalive.com.py.</p>
    </InfoPage>
  );
}
