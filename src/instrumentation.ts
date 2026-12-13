/** Se ejecuta una vez al iniciar el servidor: arranca los recordatorios de clases (push 10 minutos antes). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.DISABLE_SCHEDULER === "true") return;
  const { startScheduler } = await import("./lib/scheduler");
  startScheduler();
}
