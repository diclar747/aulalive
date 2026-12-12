import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite una compilación de producción separada (npm run lan) sin pisar la de desarrollo
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: false,
  serverExternalPackages: ["@node-rs/argon2"],
  // Permite probar el servidor de desarrollo desde el celular en la red local
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*"],
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const security = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      // El aula usa cámara, micrófono y compartir pantalla solo desde el propio sitio
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()" },
      ...(process.env.NODE_ENV === "production"
        ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
        : []),
    ];
    return [
      { source: "/:path*", headers: security },
      {
        // El service worker siempre se revisa para que las actualizaciones lleguen enseguida
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
