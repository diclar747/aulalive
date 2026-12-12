import { processPaymentWebhook } from "@/lib/payments";

/** Webhook de la pasarela. Valida firma HMAC (header x-aulalive-signature) e idempotencia por id de evento. */
export async function POST(req: Request) {
  const raw = await req.text();
  const res = await processPaymentWebhook(raw, req.headers.get("x-aulalive-signature"));
  return Response.json(res.body, { status: res.status });
}
