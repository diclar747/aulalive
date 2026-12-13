import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = { title: "Bienvenido", robots: { index: false, follow: false } };

/** Punto de entrada de la app instalada (start_url del manifest). */
export default async function AppEntry() {
  const user = await getUser();
  return <Onboarding loggedIn={!!user} firstName={user?.name.split(" ")[0] ?? null} />;
}
