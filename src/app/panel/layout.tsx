import type { Metadata } from "next";

// El panel es privado: los buscadores no lo indexan.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  return children;
}
