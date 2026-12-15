/** Solo rutas internas: rechaza `//host`, `/\host`, esquemas y caracteres de control. */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || /[\u0000-\u001f\\]/.test(raw)) return null;
  try {
    const base = "http://aulalive.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return null;
    return u.pathname + u.search + u.hash;
  } catch {
    return null;
  }
}
