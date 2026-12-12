/**
 * Publica AulaLive en la red local con HTTPS para probar desde el celular (cámara y micrófono necesitan HTTPS).
 *
 *   npm run lan            → compila (si hace falta) y sirve en https://<IP-de-esta-PC>:3443
 *
 * - Genera un certificado autofirmado en .certs/ (el celular mostrará "no es seguro": tocar Avanzado → Continuar).
 * - Usa una compilación de producción separada (.next-prod) para no interferir con `npm run dev`.
 * - Solo para pruebas en la red local. En el servidor real usar Nginx + Let's Encrypt (ver README).
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const HTTPS_PORT = Number(process.env.LAN_PORT || 3443);
const APP_PORT = Number(process.env.LAN_APP_PORT || 3100);
const DIST = ".next-prod";

const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);

/* ── Certificado autofirmado para localhost + IPs de la red ── */
const certDir = path.join(root, ".certs");
const keyFile = path.join(certDir, "lan-key.pem");
const certFile = path.join(certDir, "lan-cert.pem");
const sanFile = path.join(certDir, "san.txt");
const san = ["DNS:localhost", "IP:127.0.0.1", ...ips.map((ip) => `IP:${ip}`)].join(",");
if (!existsSync(certFile) || !existsSync(sanFile) || readFileSync(sanFile, "utf8") !== san) {
  mkdirSync(certDir, { recursive: true });
  console.log("→ Generando certificado para", san);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "365",
    "-keyout", keyFile, "-out", certFile, "-subj", "/CN=AulaLive local", "-addext", `subjectAltName=${san}`], { stdio: "inherit" });
  writeFileSync(sanFile, san);
}

/* ── Compilación de producción separada ── */
const env = { ...process.env, NEXT_DIST_DIR: DIST };
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
if (process.argv.includes("--build") || !existsSync(path.join(root, DIST, "BUILD_ID"))) {
  console.log("→ Compilando versión de producción (puede tardar unos minutos)…");
  execFileSync(process.execPath, [nextBin, "build"], { cwd: root, env, stdio: "inherit" });
}

const app = spawn(process.execPath, [nextBin, "start", "-p", String(APP_PORT), "-H", "127.0.0.1"], { cwd: root, env, stdio: "inherit" });
app.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => app.kill(sig));

/* ── Proxy HTTPS → app (como haría Nginx en el servidor) ── */
const server = https.createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, (req, res) => {
  const remote = req.socket.remoteAddress ?? "";
  const headers = { ...req.headers, "x-forwarded-for": remote, "x-real-ip": remote, "x-forwarded-proto": "https" };
  const up = http.request({ host: "127.0.0.1", port: APP_PORT, method: req.method, path: req.url, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end("AulaLive todavía está iniciando… recargá en unos segundos.");
  });
  req.pipe(up);
});
server.listen(HTTPS_PORT, "0.0.0.0", () => {
  console.log("\n✔ AulaLive en la red local (HTTPS):");
  for (const ip of ips) console.log(`   https://${ip}:${HTTPS_PORT}`);
  console.log(`   https://localhost:${HTTPS_PORT}`);
  console.log("  El celular tiene que estar en el mismo Wi-Fi. Aceptá el aviso de certificado (Avanzado → Continuar).\n");
});
