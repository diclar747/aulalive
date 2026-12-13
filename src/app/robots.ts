import type { MetadataRoute } from "next";
import { abs, SITE_URL } from "@/lib/seo";

// Se arma en cada pedido para usar siempre la dirección pública configurada en el servidor.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Zonas privadas o sin valor para buscadores
      disallow: ["/panel", "/api/", "/aula/", "/checkout/", "/offline", "/login"],
    },
    sitemap: abs("/sitemap.xml"),
    host: SITE_URL,
  };
}
