import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createSession, homeFor } from "@/lib/auth";
import {
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_PATH,
  UnverifiedEmailError,
  exchangeGoogleCode,
  googleEnabled,
  readGoogleState,
  signInWithGoogle,
  type GoogleSignIn,
} from "@/lib/google";

/** Vuelta desde Google: valida state (cookie firmada), canjea el código con PKCE, verifica el id_token e inicia sesión. */
export async function GET(req: NextRequest) {
  if (!googleEnabled()) redirect("/login?google=config");
  const sp = req.nextUrl.searchParams;
  const jar = await cookies();
  const st = await readGoogleState(jar.get(GOOGLE_STATE_COOKIE)?.value);
  jar.set(GOOGLE_STATE_COOKIE, "", { path: GOOGLE_STATE_PATH, maxAge: 0 });

  if (sp.get("error")) redirect("/login?google=cancelado");
  const code = sp.get("code");
  if (!st || !code || sp.get("state") !== st.state) redirect("/login?google=vencido");

  let result: GoogleSignIn | null = null;
  let failure = "fallo";
  try {
    const profile = await exchangeGoogleCode(code, st);
    result = await signInWithGoogle(profile, st.role);
  } catch (e) {
    if (e instanceof UnverifiedEmailError) failure = "correo";
    else console.error("[google] ingreso fallido:", e instanceof Error ? e.message : e);
  }
  if (!result) redirect(`/login?google=${failure}`);
  if (result.status !== "ACTIVE") redirect("/login?google=suspendida");

  await createSession(result.userId, (await headers()).get("user-agent"));
  if (result.created) redirect(result.role === "TEACHER" ? "/panel/profesor/perfil?bienvenida=google" : "/panel/alumno");
  redirect(st.next ?? homeFor(result.role));
}
