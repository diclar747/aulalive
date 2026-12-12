import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { InfoPage } from "@/components/info-page";

export const metadata: Metadata = { title: "Contacto" };

export default function Page() {
  return (
    <InfoPage title="Contacto" subtitle="Estamos para ayudarte.">
      <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-brand-600" /> soporte@aulalive.com.py</p>
      <p className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-brand-600" /> WhatsApp: +595 9xx xxx xxx</p>
      <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-600" /> Asunción, Paraguay</p>
      <p>Horario de atención: lunes a viernes de 8:00 a 18:00 (hora de Asunción).</p>
    </InfoPage>
  );
}
