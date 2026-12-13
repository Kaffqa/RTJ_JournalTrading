import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { sha256Hex } from "./lib/crypto";

function readEnv(key: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return (proc?.env?.[key] || "").trim();
}

async function sha512Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-512", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const http = httpRouter();

http.route({
  path: "/webhooks/midtrans",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const serverKey = readEnv("MIDTRANS_SERVER_KEY");
    if (!serverKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "MIDTRANS_SERVER_KEY is not configured" }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }

    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const orderId = typeof payload.order_id === "string" ? payload.order_id : "";
    const statusCode = typeof payload.status_code === "string" ? payload.status_code : "";
    const grossAmount = typeof payload.gross_amount === "string" ? payload.gross_amount : "";
    const signatureKey =
      typeof payload.signature_key === "string" ? payload.signature_key.toLowerCase() : "";
    const transactionStatus =
      typeof payload.transaction_status === "string" ? payload.transaction_status : "";

    if (!orderId || !statusCode || !grossAmount || !signatureKey || !transactionStatus) {
      return new Response(JSON.stringify({ ok: false, error: "Missing required fields" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const expectedSig = await sha512Hex(`${orderId}${statusCode}${grossAmount}${serverKey}`);
    if (!timingSafeEqual(expectedSig, signatureKey)) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const result = await ctx.runMutation(internal.billing.applyMidtransNotification, {
      orderId,
      transactionStatus,
      fraudStatus: typeof payload.fraud_status === "string" ? payload.fraud_status : undefined,
      rawGrossAmount: grossAmount,
      transactionId:
        typeof payload.transaction_id === "string" ? payload.transaction_id : undefined,
      paymentType: typeof payload.payment_type === "string" ? payload.payment_type : undefined,
    });

    return new Response(JSON.stringify({ ok: true, status: result.status }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-RTJ-Token",
  "Content-Type": "application/json",
};

http.route({
  path: "/webhooks/broker-sync",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }),
});

http.route({
  path: "/webhooks/broker-sync",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON body" }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }

    const rawToken = (
      request.headers.get("X-RTJ-Token") ||
      (typeof payload.token === "string" ? payload.token : "")
    ).trim();

    if (!rawToken) {
      return new Response(JSON.stringify({ ok: false, error: "Missing X-RTJ-Token" }), {
        status: 401,
        headers: CORS_HEADERS,
      });
    }

    const tokenHash = await sha256Hex(rawToken);
    const isPing = Boolean(payload.ping);
    const rawTrades = Array.isArray(payload.trades)
      ? payload.trades
      : payload.ticket || payload.symbol || payload.sym
        ? [payload]
        : [];

    const normalized = rawTrades
      .slice(0, 100)
      .map((item) => {
        const t = (item || {}) as Record<string, unknown>;
        const rawDir = String(t.dir || t.type || t.side || "Buy").toLowerCase();
        const dir: "Buy" | "Sell" =
          rawDir.includes("sell") || rawDir.includes("short") || rawDir === "1"
            ? "Sell"
            : "Buy";
        const entry = Number(t.entry || t.openPrice || 0) || 0;
        const exit = Number(t.exit || t.closePrice || 0) || 0;
        const sl = Number(t.sl || 0) || 0;
        const tp = Number(t.tp || 0) || 0;
        const pnl = Number(t.pnl ?? t.profit ?? 0) || 0;
        const lot = Number(t.lot ?? t.volume ?? 0) || 0;
        const rr = Number(t.rr || 0) || 0;
        const sym = String(t.sym || t.symbol || "UNKNOWN").trim().toUpperCase();
        const dateRaw = String(t.date || t.closeTime || "").trim();
        const date = /^\d{4}-\d{2}-\d{2}/.test(dateRaw)
          ? dateRaw.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        const brokerId = String(
          t.brokerId || t.ticket || `${sym}-${date}-${entry}-${exit}-${pnl}`
        ).slice(0, 120);

        return {
          brokerId,
          sym,
          dir,
          date,
          entry,
          exit,
          sl,
          tp,
          pnl: Number(pnl.toFixed(2)),
          rr: Number(rr.toFixed(2)),
          lot,
          sess: String(t.sess || "London").slice(0, 30),
          note: String(t.note || t.comment || "Auto-sync Webhook EA/cBot").slice(0, 300),
        };
      });

    const result = await ctx.runMutation(
      internal.brokerSync.ingestWebhookTradesInternal,
      {
        tokenHash,
        ping: isPing,
        trades: normalized,
      }
    );

    if (result.status === "invalid_token") {
      return new Response(JSON.stringify({ ok: false, error: "Invalid sync token" }), {
        status: 401,
        headers: CORS_HEADERS,
      });
    }

    if (
      result.status === "paused_plan_required" ||
      result.status === "account_suspended"
    ) {
      return new Response(
        JSON.stringify({
          ok: false,
          status: result.status,
          error:
            result.status === "paused_plan_required"
              ? "Pro plan required to ingest auto-sync trades"
              : "Account suspended",
        }),
        {
          status: 403,
          headers: CORS_HEADERS,
        }
      );
    }

    if (result.status === "rate_limited") {
      return new Response(
        JSON.stringify({
          ok: false,
          status: "rate_limited",
          error: "Too many webhook requests (max 60/min per connection)",
        }),
        {
          status: 429,
          headers: CORS_HEADERS,
        }
      );
    }

    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  }),
});

export default http;
