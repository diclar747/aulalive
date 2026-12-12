"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, QrCode, Timer, Lock } from "lucide-react";
import { ActionForm, SubmitButton } from "./form";
import { sandboxPay } from "@/app/actions/booking";

function FakeQr({ seed }: { seed: string }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const cells: boolean[] = [];
  for (let i = 0; i < 25 * 25; i++) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
    cells.push((h & 3) === 0 || (h & 7) === 5);
  }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#141838" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#141838" />
    </g>
  );
  return (
    <svg viewBox="-1 -1 27 27" className="h-48 w-48" shapeRendering="crispEdges" aria-label="Código QR de prueba">
      <rect x="-1" y="-1" width="27" height="27" fill="#fff" />
      {cells.map((on, i) => {
        const x = i % 25, y = Math.floor(i / 25);
        const inFinder = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);
        return on && !inFinder ? <rect key={i} x={x} y={y} width="1" height="1" fill="#141838" /> : null;
      })}
      {finder(0, 0)}{finder(18, 0)}{finder(0, 18)}
    </svg>
  );
}

export function CheckoutClient({
  orderId,
  providerRef,
  status,
  holdExpiresAt,
  sandbox,
}: {
  orderId: string;
  providerRef: string;
  status: string;
  holdExpiresAt: string | null;
  /** Pasarela simulada habilitada en el servidor (PAYMENTS_SANDBOX="true"). */
  sandbox: boolean;
}) {
  const router = useRouter();
  const [method, setMethod] = useState<"QR" | "CARD">("QR");
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!holdExpiresAt || status !== "CREATED") return;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [holdExpiresAt, status]);

  // La confirmación llega por webhook al servidor: consultamos el estado hasta que cambie.
  useEffect(() => {
    if (status !== "CREATED") return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/v1/payments/${orderId}`, { cache: "no-store" });
      if (r.ok && (await r.json()).status !== "CREATED") router.refresh();
    }, 2500);
    return () => clearInterval(t);
  }, [orderId, status, router]);

  return (
    <div>
      {left !== null && (
        <p className={`mb-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${left < 120 ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
          <Timer className="h-4 w-4" /> Tu horario está reservado por {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} min
        </p>
      )}
      {!sandbox ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
          <Lock className="mx-auto h-8 w-8 text-amber-600" />
          <p className="mt-2 font-semibold text-amber-800">Pasarela de pago no configurada</p>
          <p className="mt-1 text-sm text-amber-700">
            Todavía no podemos procesar pagos en línea. No se realizó ningún cobro; tu horario se libera automáticamente al vencer la retención.
          </p>
        </div>
      ) : (
        <SandboxPanel orderId={orderId} providerRef={providerRef} method={method} setMethod={setMethod} />
      )}
    </div>
  );
}

function SandboxPanel({
  orderId,
  providerRef,
  method,
  setMethod,
}: {
  orderId: string;
  providerRef: string;
  method: "QR" | "CARD";
  setMethod: (m: "QR" | "CARD") => void;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        {(["QR", "CARD"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMethod(m)}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${method === m ? "bg-white text-brand-700 shadow" : "text-slate-500"}`}>
            {m === "QR" ? <><QrCode className="h-4 w-4" /> Pago con QR</> : <><CreditCard className="h-4 w-4" /> Tarjeta</>}
          </button>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-dashed border-brand-300 bg-brand-50/40 p-5 text-center">
        {method === "QR" ? (
          <>
            <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow"><FakeQr seed={providerRef} /></div>
            <p className="mt-3 text-sm text-slate-600">Escaneá con la app de tu banco o billetera.</p>
          </>
        ) : (
          <>
            <Lock className="mx-auto h-8 w-8 text-brand-600" />
            <p className="mt-2 text-sm text-slate-600">
              Los datos de la tarjeta se ingresan en el formulario seguro del procesador de pagos. AulaLive nunca almacena números de tarjeta ni CVV.
            </p>
          </>
        )}
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-amber-600">Entorno de prueba · Pasarela simulada</p>
      </div>

      <ActionForm action={sandboxPay} className="mt-5 space-y-2">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="method" value={method} />
        <SubmitButton className="btn btn-primary w-full py-3" pendingText="Procesando pago…">Simular pago aprobado</SubmitButton>
        <button name="outcome" value="fail" className="btn btn-ghost w-full text-xs text-slate-500">Simular pago rechazado</button>
      </ActionForm>
    </>
  );
}
