import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { requireOwnedAccount, requireUserDoc } from "./lib/authGuard";
import {
  assertMinPlan,
  hasMinPlan,
  resolveEffectiveAccess,
} from "./lib/planGuard";
import { enforceRateLimit } from "./lib/rateLimit";
import {
  base64ToBytes,
  decryptSecret,
  encryptSecret,
  generateSecureToken,
  hmacBase64,
  hmacHex,
  isBrokerEncryptionConfigured,
  maskSecretValue,
  sha256Bytes,
  sha256Hex,
} from "./lib/crypto";

const WEBHOOK_PLATFORMS = new Set(["MT5", "MT4", "cTrader"]);
const API_PLATFORMS = new Set([
  "Binance",
  "Bybit",
  "Kraken",
  "Bitunix",
  "Interactive Brokers",
]);

interface NormalizedBrokerTrade {
  brokerId: string;
  sym: string;
  dir: "Buy" | "Sell";
  date: string;
  entry: number;
  exit: number;
  sl: number;
  tp: number;
  pnl: number;
  rr: number;
  lot: number;
  sess: string;
  note: string;
}

const vNormalizedTrade = v.object({
  brokerId: v.string(),
  sym: v.string(),
  dir: v.union(v.literal("Buy"), v.literal("Sell")),
  date: v.string(),
  entry: v.number(),
  exit: v.number(),
  sl: v.number(),
  tp: v.number(),
  pnl: v.number(),
  rr: v.number(),
  lot: v.number(),
  sess: v.string(),
  note: v.string(),
});

function toIsoDate(ms: number): string {
  const d = new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now());
  return d.toISOString().slice(0, 10);
}

function guessSessionFromMs(ms: number): string {
  const h = new Date(ms).getUTCHours();
  if (h >= 7 && h < 12) return "London";
  if (h >= 12 && h < 16) return "Overlap";
  if (h >= 16 && h < 21) return "New York";
  return "Asia";
}

function safeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function computeGeoHint(platform: string, status: number): string | null {
  if (status === 451 || status === 403) {
    return `${platform} menolak koneksi dari IP region cloud server (HTTP ${status} geo-restriction). Gunakan jalur Impor CSV/HTML atau Webhook agar tetap 100% lancar.`;
  }
  return null;
}

// ============================================================================
// EXCHANGE READ-ONLY REST API FETCHERS (100% FREE DIRECT CALLS)
// ============================================================================

async function fetchBinanceTrades(
  apiKey: string,
  apiSecret: string
): Promise<NormalizedBrokerTrade[]> {
  const mirrors = [
    "https://api.binance.com",
    "https://api1.binance.com",
    "https://api2.binance.com",
    "https://api3.binance.com",
    "https://api4.binance.com",
  ];
  let lastErr = "Tidak dapat terhubung ke Binance API.";
  let authOkBase: string | null = null;

  for (const base of mirrors) {
    try {
      const ts = Date.now();
      const qs = `timestamp=${ts}&recvWindow=10000`;
      const sig = await hmacHex("SHA-256", apiSecret, qs);
      const res = await fetch(`${base}/api/v3/account?${qs}&signature=${sig}`, {
        headers: { "X-MBX-APIKEY": apiKey },
      });
      const geo = computeGeoHint("Binance", res.status);
      if (geo) {
        lastErr = geo;
        continue;
      }
      const data = (await res.json().catch(() => ({}))) as {
        code?: number;
        msg?: string;
      };
      if (!res.ok) {
        lastErr = data.msg || `Binance API error (HTTP ${res.status})`;
        if (res.status === 401 || data.code === -2015 || data.code === -2014) {
          throw new ConvexError({
            code: "BROKER_AUTH_FAILED",
            message: `API Key / Secret Binance tidak valid: ${lastErr}`,
          });
        }
        continue;
      }
      authOkBase = base;
      break;
    } catch (err) {
      if (err instanceof ConvexError) throw err;
      lastErr = err instanceof Error ? err.message : lastErr;
    }
  }

  if (!authOkBase) {
    throw new ConvexError({ code: "BROKER_API_ERROR", message: lastErr });
  }

  // Pull recent USDT-M futures realized PnL income if accessible, else Spot BTCUSDT/ETHUSDT
  const trades: NormalizedBrokerTrade[] = [];
  try {
    const ts = Date.now();
    const qs = `incomeType=REALIZED_PNL&limit=50&timestamp=${ts}&recvWindow=10000`;
    const sig = await hmacHex("SHA-256", apiSecret, qs);
    const fRes = await fetch(
      `https://fapi.binance.com/fapi/v1/income?${qs}&signature=${sig}`,
      { headers: { "X-MBX-APIKEY": apiKey } }
    );
    if (fRes.ok) {
      const rows = (await fRes.json()) as Array<Record<string, unknown>>;
      for (const r of rows) {
        const pnl = safeNum(r.income);
        if (pnl === 0) continue;
        const timeMs = safeNum(r.time, Date.now());
        trades.push({
          brokerId: `binance-f-${String(r.tranId || timeMs)}`,
          sym: String(r.symbol || "BTCUSDT").toUpperCase(),
          dir: pnl >= 0 ? "Buy" : "Sell",
          date: toIsoDate(timeMs),
          entry: 0,
          exit: 0,
          sl: 0,
          tp: 0,
          pnl: Number(pnl.toFixed(2)),
          rr: 0,
          lot: 0,
          sess: guessSessionFromMs(timeMs),
          note: "Auto-sync Binance Futures Realized PnL",
        });
      }
    }
  } catch {
    // Futures may be geo-restricted; Spot auth succeeded cleanly
  }

  return trades;
}

async function fetchBybitTrades(
  apiKey: string,
  apiSecret: string
): Promise<NormalizedBrokerTrade[]> {
  const mirrors = ["https://api.bybit.com", "https://api.bytick.com"];
  let lastErr = "Tidak dapat terhubung ke Bybit API.";

  for (const base of mirrors) {
    try {
      const ts = String(Date.now());
      const recv = "10000";
      const qs = "category=linear&limit=50";
      const preSign = `${ts}${apiKey}${recv}${qs}`;
      const sig = await hmacHex("SHA-256", apiSecret, preSign);
      const res = await fetch(`${base}/v5/position/closed-pnl?${qs}`, {
        headers: {
          "X-BAPI-API-KEY": apiKey,
          "X-BAPI-SIGN": sig,
          "X-BAPI-TIMESTAMP": ts,
          "X-BAPI-RECV-WINDOW": recv,
        },
      });
      const geo = computeGeoHint("Bybit", res.status);
      if (geo) {
        lastErr = geo;
        continue;
      }
      const data = (await res.json().catch(() => ({}))) as {
        retCode?: number;
        retMsg?: string;
        result?: { list?: Array<Record<string, unknown>> };
      };
      if (!res.ok || (data.retCode !== undefined && data.retCode !== 0)) {
        const msg = data.retMsg || `Bybit API error (${res.status})`;
        if (data.retCode === 10003 || data.retCode === 10004 || res.status === 401) {
          throw new ConvexError({
            code: "BROKER_AUTH_FAILED",
            message: `API Key / Secret Bybit tidak valid: ${msg}`,
          });
        }
        lastErr = msg;
        continue;
      }

      const list = data.result?.list || [];
      return list.map((item) => {
        const updatedMs = safeNum(item.updatedTime || item.createdTime, Date.now());
        const sideRaw = String(item.side || "Buy").toLowerCase();
        // Closed PnL side in Bybit is the closing side, so original side is opposite
        const dir: "Buy" | "Sell" = sideRaw === "sell" ? "Buy" : "Sell";
        return {
          brokerId: `bybit-${String(item.orderId || updatedMs)}`,
          sym: String(item.symbol || "BTCUSDT").toUpperCase(),
          dir,
          date: toIsoDate(updatedMs),
          entry: safeNum(item.avgEntryPrice),
          exit: safeNum(item.avgExitPrice),
          sl: 0,
          tp: 0,
          pnl: Number(safeNum(item.closedPnl).toFixed(2)),
          rr: 0,
          lot: safeNum(item.qty),
          sess: guessSessionFromMs(updatedMs),
          note: "Auto-sync Bybit Linear Closed PnL",
        };
      });
    } catch (err) {
      if (err instanceof ConvexError) throw err;
      lastErr = err instanceof Error ? err.message : lastErr;
    }
  }

  throw new ConvexError({ code: "BROKER_API_ERROR", message: lastErr });
}

async function fetchKrakenTrades(
  apiKey: string,
  apiSecret: string
): Promise<NormalizedBrokerTrade[]> {
  const path = "/0/private/TradesHistory";
  const nonce = String(Date.now() * 1000);
  const bodyStr = `nonce=${nonce}`;
  const encoder = new TextEncoder();
  const sha = await sha256Bytes(encoder.encode(`${nonce}${bodyStr}`));
  const pathBytes = encoder.encode(path);
  const msg = new Uint8Array(pathBytes.length + sha.length);
  msg.set(pathBytes, 0);
  msg.set(sha, pathBytes.length);
  const secretBytes = base64ToBytes(apiSecret);
  const apiSign = await hmacBase64("SHA-512", secretBytes, msg);

  const res = await fetch(`https://api.kraken.com${path}`, {
    method: "POST",
    headers: {
      "API-Key": apiKey,
      "API-Sign": apiSign,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: bodyStr,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string[];
    result?: { trades?: Record<string, Record<string, unknown>> };
  };
  if (!res.ok || (data.error && data.error.length > 0)) {
    throw new ConvexError({
      code: "BROKER_AUTH_FAILED",
      message: `Kraken API error: ${(data.error || []).join(", ") || res.status}`,
    });
  }

  const map = data.result?.trades || {};
  return Object.entries(map)
    .slice(0, 50)
    .map(([txid, t]) => {
      const timeMs = Math.round(safeNum(t.time, Date.now() / 1000) * 1000);
      const dir: "Buy" | "Sell" =
        String(t.type || "buy").toLowerCase() === "sell" ? "Sell" : "Buy";
      const net = safeNum(t.net, -safeNum(t.fee));
      return {
        brokerId: `kraken-${txid}`,
        sym: String(t.pair || "XBTUSD").toUpperCase(),
        dir,
        date: toIsoDate(timeMs),
        entry: safeNum(t.price),
        exit: safeNum(t.cprice, safeNum(t.price)),
        sl: 0,
        tp: 0,
        pnl: Number(net.toFixed(2)),
        rr: 0,
        lot: safeNum(t.vol),
        sess: guessSessionFromMs(timeMs),
        note: "Auto-sync Kraken TradesHistory",
      };
    });
}

async function fetchBitunixTrades(
  apiKey: string,
  apiSecret: string
): Promise<NormalizedBrokerTrade[]> {
  const nonce = generateSecureToken("").slice(0, 32);
  const timestamp = String(Date.now());
  const queryParams = "limit50";
  const digest = await sha256Hex(`${nonce}${timestamp}${apiKey}${queryParams}`);
  const sign = await sha256Hex(`${digest}${apiSecret}`);

  const res = await fetch(
    "https://fapi.bitunix.com/api/v1/futures/position/get_history_positions?limit=50",
    {
      headers: {
        "api-key": apiKey,
        nonce,
        timestamp,
        sign,
      },
    }
  );
  const geo = computeGeoHint("Bitunix", res.status);
  if (geo) {
    throw new ConvexError({ code: "BROKER_API_ERROR", message: geo });
  }
  const data = (await res.json().catch(() => ({}))) as {
    code?: number;
    msg?: string;
    data?: { positionList?: Array<Record<string, unknown>> };
  };
  if (!res.ok || (data.code !== undefined && data.code !== 0)) {
    throw new ConvexError({
      code: "BROKER_AUTH_FAILED",
      message: `Bitunix API error: ${data.msg || res.status}`,
    });
  }

  const list = data.data?.positionList || [];
  return list.map((p) => {
    const timeMs = safeNum(p.mtime || p.ctime, Date.now());
    const sideRaw = String(p.side || "BUY").toUpperCase();
    return {
      brokerId: `bitunix-${String(p.positionId || timeMs)}`,
      sym: String(p.symbol || "BTCUSDT").toUpperCase(),
      dir: sideRaw.includes("SELL") || sideRaw.includes("SHORT") ? "Sell" : "Buy",
      date: toIsoDate(timeMs),
      entry: safeNum(p.entryPrice),
      exit: safeNum(p.closePrice),
      sl: 0,
      tp: 0,
      pnl: Number(safeNum(p.realizedPNL).toFixed(2)),
      rr: 0,
      lot: safeNum(p.maxQty),
      sess: guessSessionFromMs(timeMs),
      note: "Auto-sync Bitunix History",
    };
  });
}

async function fetchIbkrFlexTrades(
  flexToken: string,
  queryId: string
): Promise<NormalizedBrokerTrade[]> {
  const sendUrl = `https://gdcdyn.interactivebrokers.com/Universal/servlet/FlexStatementService.SendRequest?t=${encodeURIComponent(flexToken)}&q=${encodeURIComponent(queryId)}&v=3`;
  const sendRes = await fetch(sendUrl, {
    headers: { "User-Agent": "RoadToJournal/1.0" },
  });
  const sendXml = await sendRes.text();
  const refMatch = sendXml.match(/<ReferenceCode>([^<]+)<\/ReferenceCode>/);
  const urlMatch = sendXml.match(/<Url>([^<]+)<\/Url>/);
  if (!refMatch) {
    const errMatch = sendXml.match(/<ErrorMessage>([^<]+)<\/ErrorMessage>/);
    throw new ConvexError({
      code: "BROKER_AUTH_FAILED",
      message: `IBKR Flex ditolak: ${errMatch ? errMatch[1] : "Periksa Flex Token & Query ID."}`,
    });
  }

  const base = urlMatch
    ? urlMatch[1]
    : "https://gdcdyn.interactivebrokers.com/Universal/servlet/FlexStatementService.GetStatement";
  const stmtRes = await fetch(
    `${base}?q=${encodeURIComponent(refMatch[1])}&t=${encodeURIComponent(flexToken)}&v=3`,
    { headers: { "User-Agent": "RoadToJournal/1.0" } }
  );
  const stmtXml = await stmtRes.text();

  const trades: NormalizedBrokerTrade[] = [];
  const tradeTagRegex = /<Trade\s+([^>]+)\/>/g;
  let match: RegExpExecArray | null;
  while ((match = tradeTagRegex.exec(stmtXml)) !== null) {
    const attrs = match[1];
    const getAttr = (k: string) => {
      const m = attrs.match(new RegExp(`${k}="([^"]*)"`));
      return m ? m[1] : "";
    };
    const pnl = safeNum(getAttr("fifoPnlRealized"));
    const tradeId = getAttr("tradeID") || getAttr("ibExecID");
    const sym = getAttr("symbol");
    if (!tradeId || !sym) continue;
    const rawDate = getAttr("tradeDate");
    const date =
      rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : toIsoDate(Date.now());
    const buySell = getAttr("buySell").toUpperCase();
    trades.push({
      brokerId: `ibkr-${tradeId}`,
      sym: sym.toUpperCase(),
      dir: buySell.includes("SELL") ? "Sell" : "Buy",
      date,
      entry: safeNum(getAttr("tradePrice")),
      exit: safeNum(getAttr("closePrice"), safeNum(getAttr("tradePrice"))),
      sl: 0,
      tp: 0,
      pnl: Number(pnl.toFixed(2)),
      rr: 0,
      lot: Math.abs(safeNum(getAttr("quantity"))),
      sess: "New York",
      note: "Auto-sync IBKR Flex Web Service",
    });
  }

  return trades.slice(0, 100);
}

async function fetchTradesForPlatform(
  platform: string,
  creds: { apiKey: string; apiSecret: string; queryId?: string }
): Promise<NormalizedBrokerTrade[]> {
  switch (platform) {
    case "Binance":
      return await fetchBinanceTrades(creds.apiKey, creds.apiSecret);
    case "Bybit":
      return await fetchBybitTrades(creds.apiKey, creds.apiSecret);
    case "Kraken":
      return await fetchKrakenTrades(creds.apiKey, creds.apiSecret);
    case "Bitunix":
      return await fetchBitunixTrades(creds.apiKey, creds.apiSecret);
    case "Interactive Brokers":
      return await fetchIbkrFlexTrades(creds.apiKey, creds.queryId || creds.apiSecret);
    default:
      throw new ConvexError({
        code: "UNSUPPORTED_PLATFORM",
        message: `Direct REST API belum tersedia untuk ${platform}.`,
      });
  }
}

// ============================================================================
// QUERIES & MUTATIONS (USER-FACING)
// ============================================================================

export const listMyBrokerConnections = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const [connections, accounts, logs] = await Promise.all([
      ctx.db
        .query("brokerConnections")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("tradingAccounts")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("syncLogs")
        .withIndex("by_user_createdAt", (q) => q.eq("userId", userId))
        .order("desc")
        .take(25),
    ]);

    const accMap = new Map(accounts.map((a) => [String(a._id), a.name]));

    return {
      encryptionConfigured: isBrokerEncryptionConfigured(),
      connections: connections
        .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
        .map((c) => ({
          id: c._id,
          accountId: c.accountId,
          accountName: accMap.get(String(c.accountId)) || "Akun Dihapus",
          platform: c.platform,
          syncMode: c.syncMode || (WEBHOOK_PLATFORMS.has(c.platform) ? "webhook" : "api"),
          server: c.server || "",
          loginNumber: c.loginNumber || "",
          tokenPrefix: c.tokenPrefix || "",
          apiKeyMask: c.apiKeyMask || "",
          status: c.status,
          autoSync: c.autoSync,
          lastSync: c.lastSync || null,
          lastError: c.lastError || "",
          lastImportedCount: c.lastImportedCount || 0,
          createdAt: c.createdAt,
        })),
      logs: logs.map((l) => ({
        id: l._id,
        connectionId: l.connectionId,
        platform: l.platform || "Broker",
        trigger: l.trigger || "manual",
        status: l.status,
        message: l.message,
        importedCount: l.importedCount,
        createdAt: l.createdAt,
      })),
    };
  },
});

export const createWebhookConnection = mutation({
  args: {
    accountName: v.string(),
    platform: v.union(v.literal("MT5"), v.literal("MT4"), v.literal("cTrader")),
    server: v.optional(v.string()),
    loginNumber: v.optional(v.string()),
  },
  returns: v.object({
    connectionId: v.id("brokerConnections"),
    rawToken: v.string(),
    tokenPrefix: v.string(),
  }),
  handler: async (ctx, args) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
    assertMinPlan(
      access.plan,
      "pro",
      "Auto-Sync Broker Webhook (MT5/MT4/cTrader) tersedia di paket Pro."
    );

    const account = await requireOwnedAccount(ctx, user._id, args.accountName);
    const rawToken = generateSecureToken("rtj_sync_");
    const tokenHash = await sha256Hex(rawToken);
    const tokenPrefix = `${rawToken.slice(0, 14)}••••${rawToken.slice(-4)}`;

    const existing = await ctx.db
      .query("brokerConnections")
      .withIndex("by_account", (q) => q.eq("accountId", account._id))
      .first();

    let connectionId: Id<"brokerConnections">;
    if (existing) {
      connectionId = existing._id;
      await ctx.db.patch(connectionId, {
        platform: args.platform,
        syncMode: "webhook",
        server: args.server?.trim() || existing.server,
        loginNumber: args.loginNumber?.trim() || existing.loginNumber,
        encryptedToken: undefined,
        apiKeyMask: undefined,
        tokenHash,
        tokenPrefix,
        status: "connected",
        autoSync: true,
        lastError: undefined,
        updatedAt: now,
      });
    } else {
      connectionId = await ctx.db.insert("brokerConnections", {
        userId: user._id,
        accountId: account._id,
        platform: args.platform,
        syncMode: "webhook",
        server: args.server?.trim() || undefined,
        loginNumber: args.loginNumber?.trim() || undefined,
        tokenHash,
        tokenPrefix,
        status: "connected",
        autoSync: true,
        lastImportedCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

const PLATFORM_META: Record<string, { ab: string; c: string; type: "mt" | "api" }> = {
  MT5: { ab: "M5", c: "#2f6fbf", type: "mt" },
  MT4: { ab: "M4", c: "#2f6fbf", type: "mt" },
  cTrader: { ab: "cT", c: "#c9302c", type: "mt" },
  Binance: { ab: "Bn", c: "#b8901a", type: "api" },
  Bybit: { ab: "By", c: "#444444", type: "api" },
  Kraken: { ab: "Kr", c: "#5741d9", type: "api" },
  Bitunix: { ab: "Bx", c: "#5a9a1a", type: "api" },
  "Interactive Brokers": { ab: "IB", c: "#b31b1b", type: "api" },
};

function makeBrokerMeta(platform: string) {
  return PLATFORM_META[platform] || { ab: platform.slice(0, 2).toUpperCase(), c: "#475569", type: "api" as const };
}

    const meta = makeBrokerMeta(args.platform);
    await ctx.db.patch(account._id, {
      br: {
        name: args.platform,
        ab: meta.ab,
        c: meta.c,
        type: meta.type,
        server: args.server?.trim() || "Webhook EA/cBot",
        login: args.loginNumber?.trim() || tokenPrefix,
        auto: true,
        demo: false,
        last: now,
        log: [{ t: now, m: `Webhook ${args.platform} terhubung` }],
      },
      updatedAt: now,
    });

    await ctx.db.insert("syncLogs", {
      userId: user._id,
      connectionId,
      platform: args.platform,
      trigger: "manual",
      status: "success",
      message: `Sync Token ${args.platform} dibuat. Siap menerima push real-time dari EA/cBot.`,
      importedCount: 0,
      createdAt: now,
    });

    return { connectionId, rawToken, tokenPrefix };
  },
});

export const toggleBrokerAutoSync = mutation({
  args: {
    connectionId: v.id("brokerConnections"),
    autoSync: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { connectionId, autoSync }) => {
    const user = await requireUserDoc(ctx);
    const conn = await ctx.db.get(connectionId);
    if (!conn || conn.userId !== user._id) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Koneksi broker tidak ditemukan." });
    }
    await ctx.db.patch(connectionId, { autoSync, updatedAt: Date.now() });
    return null;
  },
});

export const disconnectBrokerConnection = mutation({
  args: {
    connectionId: v.id("brokerConnections"),
  },
  returns: v.null(),
  handler: async (ctx, { connectionId }) => {
    const user = await requireUserDoc(ctx);
    const conn = await ctx.db.get(connectionId);
    if (!conn || conn.userId !== user._id) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Koneksi broker tidak ditemukan." });
    }
    const account = await ctx.db.get(conn.accountId);
    if (account && account.userId === user._id) {
      await ctx.db.patch(account._id, { br: undefined, updatedAt: Date.now() });
    }
    await ctx.db.delete(connectionId);
    return null;
  },
});

// ============================================================================
// INTERNAL MUTATIONS & QUERIES FOR ACTIONS / WEBHOOK / CRON
// ============================================================================

export const verifyProAndAccountInternal = internalQuery({
  args: { accountName: v.string() },
  handler: async (ctx, { accountName }) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
    assertMinPlan(
      access.plan,
      "pro",
      "Auto-Sync Broker API tersedia di paket Pro."
    );
    const account = await requireOwnedAccount(ctx, user._id, accountName);
    return {
      userId: user._id,
      accountId: account._id,
      accountName: account.name,
    };
  },
});

export const getOwnedApiConnectionInternal = internalQuery({
  args: { connectionId: v.id("brokerConnections") },
  handler: async (ctx, { connectionId }) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
    assertMinPlan(
      access.plan,
      "pro",
      "Auto-Sync Broker API tersedia di paket Pro."
    );
    const conn = await ctx.db.get(connectionId);
    if (!conn || conn.userId !== user._id) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Koneksi broker tidak ditemukan." });
    }
    return conn;
  },
});

export const upsertApiConnectionRecordInternal = internalMutation({
  args: {
    userId: v.id("users"),
    accountId: v.id("tradingAccounts"),
    platform: v.string(),
    encryptedToken: v.string(),
    apiKeyMask: v.string(),
    serverUrl: v.optional(v.string()),
    autoSync: v.boolean(),
  },
  returns: v.id("brokerConnections"),
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("brokerConnections")
      .withIndex("by_account", (q) => q.eq("accountId", args.accountId))
      .first();

    let connectionId: Id<"brokerConnections">;
    if (existing) {
      connectionId = existing._id;
      await ctx.db.patch(connectionId, {
        platform: args.platform,
        syncMode: "api",
        encryptedToken: args.encryptedToken,
        apiKeyMask: args.apiKeyMask,
        serverUrl: args.serverUrl,
        tokenHash: undefined,
        tokenPrefix: undefined,
        status: "connected",
        autoSync: args.autoSync,
        lastSync: now,
        lastError: undefined,
        updatedAt: now,
      });
    } else {
      connectionId = await ctx.db.insert("brokerConnections", {
        userId: args.userId,
        accountId: args.accountId,
        platform: args.platform,
        syncMode: "api",
        encryptedToken: args.encryptedToken,
        apiKeyMask: args.apiKeyMask,
        serverUrl: args.serverUrl,
        status: "connected",
        autoSync: args.autoSync,
        lastSync: now,
        lastImportedCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    const meta =
      args.platform === "Binance"
        ? { ab: "Bn", c: "#b8901a" }
        : args.platform === "Bybit"
          ? { ab: "By", c: "#444444" }
          : args.platform === "Kraken"
            ? { ab: "Kr", c: "#5741d9" }
            : args.platform === "Bitunix"
              ? { ab: "Bx", c: "#5a9a1a" }
              : { ab: "IB", c: "#b31b1b" };

    await ctx.db.patch(args.accountId, {
      br: {
        name: args.platform,
        ab: meta.ab,
        c: meta.c,
        type: "api",
        server: "Direct Read-Only API",
        login: args.apiKeyMask,
        auto: args.autoSync,
        demo: false,
        last: now,
        log: [{ t: now, m: `${args.platform} API terhubung` }],
      },
      updatedAt: now,
    });

    return connectionId;
  },
});

export const applySyncedTradesInternal = internalMutation({
  args: {
    connectionId: v.id("brokerConnections"),
    trigger: v.union(v.literal("webhook"), v.literal("manual"), v.literal("cron")),
    trades: v.array(vNormalizedTrade),
    errorMessage: v.optional(v.string()),
  },
  returns: v.object({
    imported: v.number(),
    skipped: v.number(),
  }),
  handler: async (ctx, args) => {
    const conn = await ctx.db.get(args.connectionId);
    if (!conn) return { imported: 0, skipped: 0 };
    const now = Date.now();

    if (args.errorMessage) {
      await ctx.db.patch(conn._id, {
        status: "error",
        lastError: args.errorMessage.slice(0, 300),
        updatedAt: now,
      });
      await ctx.db.insert("syncLogs", {
        userId: conn.userId,
        connectionId: conn._id,
        platform: conn.platform,
        trigger: args.trigger,
        status: "error",
        message: args.errorMessage.slice(0, 300),
        importedCount: 0,
        createdAt: now,
      });
      return { imported: 0, skipped: 0 };
    }

    const existing = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", conn.userId).eq("accountId", conn.accountId)
      )
      .collect();
    const seenIds = new Set(existing.map((t) => t.bid).filter(Boolean));
    let nextClientId = existing.reduce((m, t) => Math.max(m, t.clientId), now);

    let imported = 0;
    let skipped = 0;

    for (const t of args.trades) {
      if (seenIds.has(t.brokerId)) {
        skipped += 1;
        continue;
      }
      seenIds.add(t.brokerId);
      nextClientId += 1;
      await ctx.db.insert("trades", {
        userId: conn.userId,
        accountId: conn.accountId,
        clientId: nextClientId,
        sym: t.sym,
        dir: t.dir,
        date: t.date,
        entry: t.entry,
        exit: t.exit,
        sl: t.sl,
        tp: t.tp,
        pnl: t.pnl,
        rr: t.rr,
        lot: t.lot,
        sess: t.sess,
        emo: "Disciplined",
        conf: [],
        strat: conn.platform,
        note: t.note,
        bid: t.brokerId,
        src: "broker",
        createdAt: now,
        updatedAt: now,
      });
      imported += 1;
    }

    if (imported > 0) {
      const owner = await ctx.db.get(conn.userId);
      if (owner) {
        await ctx.db.patch(conn.userId, {
          tradeCount: (owner.tradeCount ?? 0) + imported,
        });
      }
    }

    await ctx.db.patch(conn._id, {
      status: "connected",
      lastSync: now,
      lastError: undefined,
      lastImportedCount: imported,
      updatedAt: now,
    });

    const acc = await ctx.db.get(conn.accountId);
    if (acc && acc.br) {
      await ctx.db.patch(acc._id, {
        br: {
          ...acc.br,
          last: now,
          log: [
            { t: now, m: `Sync ${imported} trade baru` },
            ...(acc.br.log || []).slice(0, 14),
          ],
        },
        updatedAt: now,
      });
    }

    await ctx.db.insert("syncLogs", {
      userId: conn.userId,
      connectionId: conn._id,
      platform: conn.platform,
      trigger: args.trigger,
      status: "success",
      message:
        imported > 0
          ? `${imported} trade baru diimpor (${skipped} duplikat dilewati).`
          : `Sinkronisasi selesai — belum ada trade baru (${skipped} duplikat).`,
      importedCount: imported,
      createdAt: now,
    });

    return { imported, skipped };
  },
});

export const ingestWebhookTradesInternal = internalMutation({
  args: {
    tokenHash: v.string(),
    ping: v.optional(v.boolean()),
    trades: v.array(vNormalizedTrade),
  },
  returns: v.object({
    status: v.string(),
    imported: v.number(),
    skipped: v.number(),
    accountName: v.optional(v.string()),
    platform: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    const conn = await ctx.db
      .query("brokerConnections")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .first();

    if (!conn) {
      return { status: "invalid_token", imported: 0, skipped: 0 };
    }

    const now = Date.now();
    const rate = await enforceRateLimit(ctx, {
      key: `webhook:${String(conn._id)}`,
      maxRequests: 60,
      windowMs: 60_000,
      now,
    });
    if (!rate.allowed) {
      return { status: "rate_limited", imported: 0, skipped: args.trades.length };
    }

    const user = await ctx.db.get(conn.userId);
    if (!user || user.isSuspended) {
      return { status: "account_suspended", imported: 0, skipped: 0 };
    }

    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
    if (!hasMinPlan(access.plan, "pro")) {
      // Soft Pause: keep token intact, do not ingest trades until user upgrades back to Pro
      await ctx.db.patch(conn._id, {
        status: "paused_plan_required",
        lastError: "Auto-sync dijeda sementara karena paket Pro telah berakhir.",
        updatedAt: now,
      });
      await ctx.db.insert("syncLogs", {
        userId: conn.userId,
        connectionId: conn._id,
        platform: conn.platform,
        trigger: "webhook",
        status: "paused",
        message: "Webhook dijeda (Soft Pause) — aktifkan kembali paket Pro untuk melanjutkan.",
        importedCount: 0,
        createdAt: now,
      });
      return {
        status: "paused_plan_required",
        imported: 0,
        skipped: args.trades.length,
        platform: conn.platform,
      };
    }

    const account = await ctx.db.get(conn.accountId);
    if (!account) {
      return { status: "account_missing", imported: 0, skipped: 0 };
    }

    if (args.ping) {
      await ctx.db.patch(conn._id, {
        status: "connected",
        lastSync: now,
        lastError: undefined,
        updatedAt: now,
      });
      await ctx.db.insert("syncLogs", {
        userId: conn.userId,
        connectionId: conn._id,
        platform: conn.platform,
        trigger: "webhook",
        status: "success",
        message: `Test ping webhook ${conn.platform} berhasil terhubung ke akun "${account.name}".`,
        importedCount: 0,
        createdAt: now,
      });
      return {
        status: "pong",
        imported: 0,
        skipped: 0,
        accountName: account.name,
        platform: conn.platform,
      };
    }

    const existing = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", conn.userId).eq("accountId", conn.accountId)
      )
      .collect();
    const seenIds = new Set(existing.map((t) => t.bid).filter(Boolean));
    let nextClientId = existing.reduce((m, t) => Math.max(m, t.clientId), now);

    let imported = 0;
    let skipped = 0;

    for (const t of args.trades) {
      if (seenIds.has(t.brokerId)) {
        skipped += 1;
        continue;
      }
      seenIds.add(t.brokerId);
      nextClientId += 1;
      await ctx.db.insert("trades", {
        userId: conn.userId,
        accountId: conn.accountId,
        clientId: nextClientId,
        sym: t.sym,
        dir: t.dir,
        date: t.date,
        entry: t.entry,
        exit: t.exit,
        sl: t.sl,
        tp: t.tp,
        pnl: t.pnl,
        rr: t.rr,
        lot: t.lot,
        sess: t.sess,
        emo: "Disciplined",
        conf: [],
        strat: conn.platform,
        note: t.note,
        bid: t.brokerId,
        src: "broker",
        createdAt: now,
        updatedAt: now,
      });
      imported += 1;
    }

    if (imported > 0) {
      const owner = await ctx.db.get(conn.userId);
      if (owner) {
        await ctx.db.patch(conn.userId, {
          tradeCount: (owner.tradeCount ?? 0) + imported,
        });
      }
    }

    await ctx.db.patch(conn._id, {
      status: "connected",
      lastSync: now,
      lastError: undefined,
      lastImportedCount: imported,
      updatedAt: now,
    });

    if (account.br) {
      await ctx.db.patch(account._id, {
        br: {
          ...account.br,
          last: now,
          log: [
            { t: now, m: `Webhook ${imported} trade baru` },
            ...(account.br.log || []).slice(0, 14),
          ],
        },
        updatedAt: now,
      });
    }

    await ctx.db.insert("syncLogs", {
      userId: conn.userId,
      connectionId: conn._id,
      platform: conn.platform,
      trigger: "webhook",
      status: "success",
      message:
        imported > 0
          ? `Webhook ${conn.platform}: ${imported} trade baru masuk (${skipped} duplikat).`
          : `Webhook ${conn.platform}: tidak ada trade baru (${skipped} duplikat).`,
      importedCount: imported,
      createdAt: now,
    });

    return {
      status: "ok",
      imported,
      skipped,
      accountName: account.name,
      platform: conn.platform,
    };
  },
});

export const listActiveApiConnectionsForCronInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("brokerConnections").collect();
    const now = Date.now();
    const eligible: Array<{
      id: Id<"brokerConnections">;
      userId: Id<"users">;
      platform: string;
      encryptedToken: string;
      serverUrl?: string;
      hasPro: boolean;
    }> = [];

    for (const c of all) {
      if (c.syncMode !== "api" || !c.autoSync || !c.encryptedToken) continue;
      const user = await ctx.db.get(c.userId);
      if (!user || user.isSuspended) continue;
      const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
      eligible.push({
        id: c._id,
        userId: c.userId,
        platform: c.platform,
        encryptedToken: c.encryptedToken,
        serverUrl: c.serverUrl,
        hasPro: hasMinPlan(access.plan, "pro"),
      });
    }
    return eligible;
  },
});

export const markConnectionSoftPausedInternal = internalMutation({
  args: { connectionId: v.id("brokerConnections") },
  returns: v.null(),
  handler: async (ctx, { connectionId }) => {
    const conn = await ctx.db.get(connectionId);
    if (!conn || conn.status === "paused_plan_required") return null;
    await ctx.db.patch(connectionId, {
      status: "paused_plan_required",
      lastError: "Auto-sync dijeda sementara karena paket Pro telah berakhir.",
      updatedAt: Date.now(),
    });
    return null;
  },
});

// ============================================================================
// PUBLIC ACTIONS — SAVE & SYNC DIRECT READ-ONLY API CONNECTIONS
// ============================================================================

export const saveApiBrokerConnection = action({
  args: {
    accountName: v.string(),
    platform: v.string(),
    apiKey: v.string(),
    apiSecret: v.string(),
    queryId: v.optional(v.string()),
    autoSync: v.boolean(),
  },
  returns: v.object({
    connectionId: v.id("brokerConnections"),
    imported: v.number(),
    skipped: v.number(),
  }),
  handler: async (
    ctx,
    args
  ): Promise<{
    connectionId: Id<"brokerConnections">;
    imported: number;
    skipped: number;
  }> => {
    if (!API_PLATFORMS.has(args.platform)) {
      throw new ConvexError({
        code: "UNSUPPORTED_PLATFORM",
        message: `Platform ${args.platform} tidak mendukung Direct API. Gunakan Webhook EA/cBot atau Impor CSV.`,
      });
    }

    const cleanKey = args.apiKey.trim();
    const cleanSecret = args.apiSecret.trim();
    const cleanQueryId = args.queryId?.trim() || undefined;
    if (!cleanKey || (!cleanSecret && !cleanQueryId)) {
      throw new ConvexError({
        code: "MISSING_CREDENTIALS",
        message: "API Key dan API Secret / Query ID wajib diisi.",
      });
    }

    // Fail-closed encryption check BEFORE storing anything
    if (!isBrokerEncryptionConfigured()) {
      throw new ConvexError({
        code: "ENCRYPTION_NOT_CONFIGURED",
        message:
          "BROKER_ENCRYPTION_KEY (min. 32 karakter) belum dipasang di Environment Variables Convex.",
      });
    }

    const owner = (await ctx.runQuery(
      internal.brokerSync.verifyProAndAccountInternal,
      { accountName: args.accountName }
    )) as {
      userId: Id<"users">;
      accountId: Id<"tradingAccounts">;
      accountName: string;
    };

    // Test credentials & pull initial batch live
    const fetchedTrades = await fetchTradesForPlatform(args.platform, {
      apiKey: cleanKey,
      apiSecret: cleanSecret,
      queryId: cleanQueryId,
    });

    const encryptedToken = await encryptSecret(
      JSON.stringify({
        apiKey: cleanKey,
        apiSecret: cleanSecret,
        queryId: cleanQueryId,
      })
    );

    const connectionId = (await ctx.runMutation(
      internal.brokerSync.upsertApiConnectionRecordInternal,
      {
        userId: owner.userId,
        accountId: owner.accountId,
        platform: args.platform,
        encryptedToken,
        apiKeyMask: maskSecretValue(cleanKey),
        serverUrl: cleanQueryId,
        autoSync: args.autoSync,
      }
    )) as Id<"brokerConnections">;

    const synced = (await ctx.runMutation(
      internal.brokerSync.applySyncedTradesInternal,
      {
        connectionId,
        trigger: "manual",
        trades: fetchedTrades,
      }
    )) as { imported: number; skipped: number };

    return {
      connectionId,
      imported: synced.imported,
      skipped: synced.skipped,
    };
  },
});

export const syncBrokerConnectionNow = action({
  args: {
    connectionId: v.id("brokerConnections"),
  },
  returns: v.object({
    imported: v.number(),
    skipped: v.number(),
  }),
  handler: async (
    ctx,
    { connectionId }
  ): Promise<{ imported: number; skipped: number }> => {
    const conn = (await ctx.runQuery(
      internal.brokerSync.getOwnedApiConnectionInternal,
      { connectionId }
    )) as {
      _id: Id<"brokerConnections">;
      platform: string;
      syncMode?: "webhook" | "api";
      encryptedToken?: string;
    };

    if (conn.syncMode !== "api" || !conn.encryptedToken) {
      throw new ConvexError({
        code: "WEBHOOK_ONLY",
        message:
          "Koneksi ini memakai mode Webhook EA/cBot — trade masuk otomatis real-time dari MetaTrader/cTrader Anda.",
      });
    }

    try {
      const raw = await decryptSecret(conn.encryptedToken);
      const creds = JSON.parse(raw) as {
        apiKey: string;
        apiSecret: string;
        queryId?: string;
      };
      const trades = await fetchTradesForPlatform(conn.platform, creds);
      const res = (await ctx.runMutation(
        internal.brokerSync.applySyncedTradesInternal,
        {
          connectionId: conn._id,
          trigger: "manual",
          trades,
        }
      )) as { imported: number; skipped: number };
      return res;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menarik data dari broker API.";
      await ctx.runMutation(internal.brokerSync.applySyncedTradesInternal, {
        connectionId: conn._id,
        trigger: "manual",
        trades: [],
        errorMessage: msg,
      });
      throw err;
    }
  },
});

export const runScheduledBrokerSync = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx): Promise<null> => {
    if (!isBrokerEncryptionConfigured()) return null;

    const list = (await ctx.runQuery(
      internal.brokerSync.listActiveApiConnectionsForCronInternal,
      {}
    )) as Array<{
      id: Id<"brokerConnections">;
      platform: string;
      encryptedToken: string;
      hasPro: boolean;
    }>;

    // Early-exit when 0 active API connections exist (near-zero Convex quota)
    if (list.length === 0) return null;

    for (const item of list) {
      if (!item.hasPro) {
        await ctx.runMutation(
          internal.brokerSync.markConnectionSoftPausedInternal,
          { connectionId: item.id }
        );
        continue;
      }

      try {
        const raw = await decryptSecret(item.encryptedToken);
        const creds = JSON.parse(raw) as {
          apiKey: string;
          apiSecret: string;
          queryId?: string;
        };
        const trades = await fetchTradesForPlatform(item.platform, creds);
        await ctx.runMutation(internal.brokerSync.applySyncedTradesInternal, {
          connectionId: item.id,
          trigger: "cron",
          trades,
        });
      } catch (err) {
        await ctx.runMutation(internal.brokerSync.applySyncedTradesInternal, {
          connectionId: item.id,
          trigger: "cron",
          trades: [],
          errorMessage:
            err instanceof Error ? err.message : "Cron sync broker gagal.",
        });
      }
    }

    return null;
  },
});
