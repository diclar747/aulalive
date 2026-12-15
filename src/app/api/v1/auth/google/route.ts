import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { GOOGLE_STATE_COOKIE, GOOGLE_STATE_PATH, googleEnabled, startGoogleLogin } from "@/lib/google";
import { safeNext } from "@/lib/safe-next";

/** Inicio del ingreso con Google: ?role=STUDENT|TEACHER (solo se usa si la cuenta es nueva) y ?next=/ruta interna. */
export async function GET(req: NextRequest) {
  if (!googleEnabled()) redirect("/login?google=config");
  const sp = req.nextUrl.searchParams;
  const role = sp.get("role") === "TEACHER" ? "TEACHER" : "STUDENT";
  const { url, cookie, maxAge } = await startGoogleLogin(role, safeNext(sp.get("next")));
  (await cookies()).set(GOOGLE_STATE_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // la vuelta desde Google es una navegación de primer nivel (GET)
    path: GOOGLE_STATE_PATH,
    maxAge,
  });
  redirect(url);
}
