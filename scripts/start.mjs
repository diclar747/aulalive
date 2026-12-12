// Arranque de producción: aplica las migraciones y levanta Next.
//
// En hostings que corren la app dentro de un contenedor (por ejemplo CD Cloud),
// "localhost" es el propio contenedor y no el servidor PostgreSQL. Si la
// DATABASE_URL apunta a localhost y ahí no responde nada, se prueban las
// direcciones habituales del servidor visto desde el contenedor y se usa la
// primera que acepte conexiones. Nunca se imprime la contraseña.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function canConnect(host, port, ms = 2500) {
  return new Promise((resolve) => {
    const s = connect({ host, port });
    const done = (ok) => {
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(ms, () => done(false));
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
  });
}

function defaultGateway() {
  try {
    for (const line of readFileSync("/proc/net/route", "utf8").split("\n").slice(1)) {
      const [, dest, gw] = line.trim().split(/\s+/);
      if (dest === "00000000" && gw && gw !== "00000000") {
        return gw.match(/../g).reverse().map((h) => parseInt(h, 16)).join(".");
      }
    }
  } catch {
    // No es Linux o no hay /proc: no hay gateway que probar.
  }
  return null;
}

async function resolveDatabaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.error("[arranque] Falta la variable DATABASE_URL.");
    return;
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    console.error("[arranque] DATABASE_URL no es una URL válida.");
    return;
  }
  const port = Number(url.port || 5432);
  const original = url.hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(original)) {
    console.log(`[arranque] Base de datos en ${original}:${port}`);
    return;
  }

  const extra = (process.env.DB_HOST_CANDIDATES || "").split(",").map((h) => h.trim());
  const candidates = [
    original,
    ...extra,
    "host.docker.internal",
    defaultGateway(),
    "172.17.0.1",
    "postgres",
    "postgresql",
    "db",
  ].filter((h, i, all) => h && all.indexOf(h) === i);

  for (const host of candidates) {
    const ok = await canConnect(host, port);
    console.log(`[arranque] ${host}:${port} ${ok ? "responde" : "no responde"}`);
    if (ok) {
      if (host !== original) {
        url.hostname = host;
        process.env.DATABASE_URL = url.toString();
        console.log(`[arranque] Usando ${host} en lugar de ${original} para la base de datos.`);
      }
      return;
    }
  }
  console.error(
    `[arranque] Ninguna dirección respondió en el puerto ${port}. ` +
      "Revisá que PostgreSQL acepte conexiones desde las aplicaciones o definí DB_HOST_CANDIDATES.",
  );
}

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: root, env: process.env, stdio: "inherit" });
    child.on("exit", (code, signal) => resolve(signal ? 1 : (code ?? 1)));
    for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => child.kill(sig));
  });
}

// Carga opcional de datos de demostración (SEED_DEMO=true). El seed borra todo
// antes de cargar, así que solo corre si la base no tiene usuarios ni materias.
async function seedDemoIfEmpty() {
  if (process.env.SEED_DEMO !== "true") return;
  const { default: prismaPkg } = await import("@prisma/client");
  const db = new prismaPkg.PrismaClient();
  let users;
  let subjects;
  try {
    [users, subjects] = await Promise.all([db.user.count(), db.subject.count()]);
  } finally {
    await db.$disconnect();
  }
  if (users > 0 || subjects > 0) {
    console.log(`[arranque] SEED_DEMO: la base ya tiene datos (${users} usuarios, ${subjects} materias); no se carga nada. Podés quitar la variable.`);
    return;
  }
  const tsx = join(root, "node_modules/tsx/dist/cli.mjs");
  if (!existsSync(tsx)) {
    console.error("[arranque] SEED_DEMO: falta tsx en node_modules; no se pudieron cargar los datos.");
    return;
  }
  console.log("[arranque] SEED_DEMO: base vacía, cargando datos de demostración…");
  const code = await run([tsx, join(root, "prisma/seed.ts")]);
  console.log(code === 0 ? "[arranque] SEED_DEMO: datos cargados. Quitá la variable SEED_DEMO." : `[arranque] SEED_DEMO: el seed terminó con error (${code}).`);
}

await resolveDatabaseUrl();

const migrated = await run([join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"]);
if (migrated !== 0) process.exit(migrated);

try {
  await seedDemoIfEmpty();
} catch (e) {
  console.error("[arranque] SEED_DEMO: no se pudo revisar la base:", e?.message ?? e);
}

process.exit(await run([join(root, "node_modules/next/dist/bin/next"), "start", ...process.argv.slice(2)]));
