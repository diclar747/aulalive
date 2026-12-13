import type { Metadata } from "next";
import { OG_BASE } from "@/lib/seo";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { InfoPage } from "@/components/info-page";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/components/whatsapp-button";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Contactá al equipo de AulaLive: soporte para alumnos y profesores, consultas sobre pagos, retiros y clases online en Paraguay.",
  keywords: ["contacto AulaLive","soporte clases online Paraguay"],
  alternates: { canonical: "/contacto" },
  openGraph: { ...OG_BASE, url: "/contacto", title: "Contacto · AulaLive", description: "Contactá al equipo de AulaLive: soporte para alumnos y profesores, consultas sobre pagos, retiros y clases online en Paraguay." },
};

export default function Page() {
  return (
    <InfoPage title="Contacto" subtitle="Estamos para ayudarte.">
      <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-brand-600" /> soporte@aulalive.com.py</p>
      <p className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-brand-600" /> WhatsApp:{" "}
        <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 hover:underline">{WHATSAPP_DISPLAY}</a>
      </p>
      <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-600" /> Asunción, Paraguay</p>
      <p>Horario de atención: lunes a viernes de 8:00 a 18:00 (hora de Asunción).</p>
    </InfoPage>
  );
}
