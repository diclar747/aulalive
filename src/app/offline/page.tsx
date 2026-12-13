import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { LogoMark } from "@/components/ui";
import { ReloadButton } from "./reload-button";

export const metadata: Metadata = { title: "Sin conexión", robots: { index: false, follow: false } };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-navy-950 px-6 text-center text-white">
      <LogoMark className="h-14 w-14" />
      <div className="mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
        <WifiOff className="h-8 w-8 text-coral-400" />
      </div>
      <h1 className="mt-6 text-2xl font-extrabold">Sin conexión a internet</h1>
      <p className="mt-2 max-w-xs text-brand-200">Revisá tu Wi-Fi o datos móviles. Tus clases te esperan apenas vuelvas a estar en línea.</p>
      <ReloadButton />
    </main>
  );
}
