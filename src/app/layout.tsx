import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";
import { BASE_KEYWORDS, SITE_DESCRIPTION, SITE_URL, OG_BASE } from "@/lib/seo";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "AulaLive — Clases particulares online en vivo en Paraguay", template: "%s · AulaLive" },
  description: SITE_DESCRIPTION,
  keywords: BASE_KEYWORDS,
  applicationName: "AulaLive",
  authors: [{ name: "AulaLive", url: SITE_URL }],
  creator: "AulaLive",
  publisher: "AulaLive",
  category: "education",
  openGraph: {
    ...OG_BASE,
    url: "/",
    title: "AulaLive — Clases particulares online en vivo en Paraguay",
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: "AulaLive — Clases online en vivo en Paraguay", description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  appleWebApp: { title: "AulaLive", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0c1440",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
