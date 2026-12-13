import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { deleteStorageIds, requireOwnedAccount, requireUserDoc } from "./lib/authGuard";
import {
  assertMinPlan,
  collectDistinctUserStrategies,
  FREE_STRATEGY_LIMIT,
  normalizeStrategyKey,
  resolveEffectiveAccess,
} from "./lib/planGuard";
import { vBrokerConfig, vProTradeFields } from "./schema";

const vTradeInput = v.object({
  clientId: v.optional(v.number()),
  bid: v.optional(v.string()),
  src: v.optional(
    v.union(
      v.literal("manual"),
      v.literal("csv"),
      v.literal("broker"),
      v.literal("voice")
    )
  ),
  sym: v.string(),
  dir: v.union(v.literal("Buy"), v.literal("Sell")),
  date: v.string(),
  entry: v.union(v.string(), v.number()),
  exit: v.union(v.string(), v.number()),
  sl: v.union(v.string(), v.number()),
  tp: v.union(v.string(), v.number()),
  pnl: v.number(),
  rr: v.number(),
  lot: v.number(),
  sess: v.string(),
  emo: v.string(),
  conf: v.array(v.string()),
  strat: v.string(),
  note: v.string(),
  imageStorageIds: v.optional(v.array(v.id("_storage"))),
  imageUrls: v.optional(v.array(v.string())),
  shotStorageId: v.optional(v.id("_storage")),
  shotUrl: v.optional(v.string()),
  f: v.optional(vProTradeFields),
});

function assertFiniteTradeNumbers(input: { pnl: number; rr: number; lot: number }) {
  if (!Number.isFinite(input.pnl) || !Number.isFinite(input.rr) || !Number.isFinite(input.lot)) {
    throw new ConvexError({
      code: "INVALID_NUMERIC",
      message: "Nilai P&L, RR, dan Lot harus berupa angka valid.",
    });
  }
}

export const getWorkspaceData = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const user = await ctx.db.get(userId);
    if (!user) return null;

    const [
      accountsRaw,
      notesRaw,
      psyRaw,
      rulesRaw,
      userNewsRaw,
      globalNewsRaw,
    ] = await Promise.all([
      ctx.db
        .query("tradingAccounts")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("notes")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("psychologyLogs")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("strategyRules")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("economicNews")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("economicNews")
        .withIndex("by_user", (q) => q.eq("userId", undefined))
        .collect(),
    ]);

    const sortedAccounts = accountsRaw.sort((a, b) => a.sortOrder - b.sortOrder);

    const tradesPerAccount = await Promise.all(
      sortedAccounts.map((acc) =>
        ctx.db
          .query("trades")
          .withIndex("by_user_account", (q) =>
            q.eq("userId", userId).eq("accountId", acc._id)
          )
          .collect()
      )
    );

    const storageUrlPairs: { storageId: Id<"_storage">; url: string }[] = [];
    const resolveStorage = async (id: Id<"_storage">): Promise<string | null> => {
      const url = await ctx.storage.getUrl(id);
      if (url) storageUrlPairs.push({ storageId: id, url });
      return url;
    };

    const accounts = await Promise.all(
      sortedAccounts.map(async (acc, idx) => {
        const rawTrades = tradesPerAccount[idx] || [];
        const resolvedTrades = await Promise.all(
          rawTrades.map(async (t) => {
            const storageImgUrls = t.imageStorageIds?.length
              ? (await Promise.all(t.imageStorageIds.map(resolveStorage))).filter(
                  (u): u is string => Boolean(u)
                )
              : [];
            const shotFromStorage = t.shotStorageId
              ? await resolveStorage(t.shotStorageId)
              : null;
            const mergedImgs = [...storageImgUrls, ...(t.imageUrls || [])];
            const shot = shotFromStorage ?? t.shotUrl ?? null;

            return {
              id: t.clientId,
              bid: t.bid,
              src: t.src,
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
              emo: t.emo,
              conf: t.conf,
              strat: t.strat,
              note: t.note,
              imgs: mergedImgs,
              ...(shot ? { shot } : {}),
              ...(t.f ? { f: t.f } : {}),
            };
          })
        );

        return {
          name: acc.name,
          account: {
            bal: acc.bal,
            dd: acc.dd,
            ddd: acc.ddd,
            type: acc.type,
            ddType: acc.ddType,
            target: acc.target,
            t: resolvedTrades,
            ...(acc.br ? { br: acc.br } : {}),
          },
        };
      })
    );

    const notes = await Promise.all(
      notesRaw
        .sort((a, b) => b.pin - a.pin || b.up - a.up)
        .map(async (n) => {
          const storageImgUrls = n.imageStorageIds?.length
            ? (await Promise.all(n.imageStorageIds.map(resolveStorage))).filter(
                (u): u is string => Boolean(u)
              )
            : [];
          return {
            id: n.clientId,
            title: n.title,
            body: n.body,
            ...(n.bodyHtml ? { bodyHtml: n.bodyHtml } : {}),
            tags: n.tags,
            imgs: [...storageImgUrls, ...(n.imageUrls || [])],
            pin: n.pin,
            ts: n.ts,
            up: n.up,
            cm: n.cm,
          };
        })
    );

    const psy = psyRaw
      .sort((a, b) => b.clientId - a.clientId)
      .map((p) => ({
        id: p.clientId,
        date: p.date,
        emo: p.emo,
        score: p.score,
        revenge: p.revenge,
        note: p.note,
      }));

    const rules: Record<string, string> = {};
    for (const r of rulesRaw) {
      rules[r.strategyName] = r.rules;
    }

    const news: Record<
      string,
      {
        time: string;
        cur: string;
        ev: string;
        imp: "High" | "Medium" | "Low";
        act: string;
        fc: string;
        pv: string;
      }[]
    > = {};
    for (const item of [...globalNewsRaw, ...userNewsRaw]) {
      const bucket = news[item.date] || [];
      bucket.push({
        time: item.time,
        cur: item.cur,
        ev: item.ev,
        imp: item.imp,
        act: item.act,
        fc: item.fc,
        pv: item.pv,
      });
      news[item.date] = bucket;
    }
    for (const dateKey of Object.keys(news)) {
      news[dateKey].sort((a, b) => a.time.localeCompare(b.time));
    }

    return {
      accounts,
      notes,
      psy,
      rules,
      news,
      storageUrlPairs,
    };
  },
});

function hasProFields(f: Record<string, unknown> | undefined): boolean {
  if (!f) return false;
  return Object.values(f).some((val) =>
    Array.isArray(val) ? val.length > 0 : Boolean(val)
  );
}

export const upsertTrade = mutation({
  args: {
    accountName: v.string(),
    editClientId: v.optional(v.union(v.number(), v.null())),
    trade: vTradeInput,
  },
  returns: v.number(),
  handler: async (ctx, { accountName, editClientId, trade }) => {
    assertFiniteTradeNumbers(trade);
    const userId = (await requireUserDoc(ctx))._id;
    const account = await requireOwnedAccount(ctx, userId, accountName);
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, userId, now, now);

    if (trade.src === "voice") {
      assertMinPlan(
        access.plan,
        "pro",
        "Voice Trade Entry tersedia di paket Pro."
      );
    }

    const existing = editClientId
      ? await ctx.db
          .query("trades")
          .withIndex("by_user_account_clientId", (q) =>
            q.eq("userId", userId).eq("accountId", account._id).eq("clientId", editClientId)
          )
          .first()
      : null;

    if (access.plan === "free") {
      const incomingHasPro = hasProFields(trade.f as Record<string, unknown> | undefined);
      if (incomingHasPro) {
        const unchanged =
          existing &&
          JSON.stringify(trade.f || {}) === JSON.stringify(existing.f || {});
        if (!unchanged) {
          assertMinPlan(
            access.plan,
            "plus",
            "Pro Mode di Add Trade tersedia di paket Plus & Pro."
          );
        }
      }

      const stratKey = normalizeStrategyKey(trade.strat);
      if (stratKey) {
        const distinct = await collectDistinctUserStrategies(ctx, userId);
        if (!distinct.has(stratKey) && distinct.size >= FREE_STRATEGY_LIMIT) {
          throw new ConvexError({
            code: "PLAN_UPGRADE_REQUIRED",
            requiredPlan: "plus",
            message:
              "Paket Free dibatasi maksimal 5 strategi. Upgrade ke Plus untuk strategi tanpa batas.",
          });
        }
      }
    }

    if (existing) {
      const nextIds = new Set(trade.imageStorageIds || []);
      const orphaned: Id<"_storage">[] = (existing.imageStorageIds || []).filter(
        (id) => !nextIds.has(id)
      );
      if (existing.shotStorageId && existing.shotStorageId !== trade.shotStorageId) {
        orphaned.push(existing.shotStorageId);
      }
      await deleteStorageIds(ctx, orphaned);

      await ctx.db.patch(existing._id, {
        bid: trade.bid,
        src: trade.src,
        sym: trade.sym.trim().toUpperCase(),
        dir: trade.dir,
        date: trade.date,
        entry: trade.entry,
        exit: trade.exit,
        sl: trade.sl,
        tp: trade.tp,
        pnl: trade.pnl,
        rr: trade.rr,
        lot: trade.lot,
        sess: trade.sess,
        emo: trade.emo,
        conf: trade.conf,
        strat: trade.strat,
        note: trade.note,
        imageStorageIds: trade.imageStorageIds,
        imageUrls: trade.imageUrls,
        shotStorageId: trade.shotStorageId,
        shotUrl: trade.shotUrl,
        f: trade.f,
        updatedAt: now,
      });
      return existing.clientId;
    }

    const existingTrades = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", userId).eq("accountId", account._id)
      )
      .collect();
    const maxClientId = existingTrades.reduce((m, t) => Math.max(m, t.clientId), 0);
    const clientId = trade.clientId && trade.clientId > maxClientId ? trade.clientId : maxClientId + 1;

    await ctx.db.insert("trades", {
      userId,
      accountId: account._id,
      clientId,
      bid: trade.bid,
      src: trade.src,
      sym: trade.sym.trim().toUpperCase(),
      dir: trade.dir,
      date: trade.date,
      entry: trade.entry,
      exit: trade.exit,
      sl: trade.sl,
      tp: trade.tp,
      pnl: trade.pnl,
      rr: trade.rr,
      lot: trade.lot,
      sess: trade.sess,
      emo: trade.emo,
      conf: trade.conf,
      strat: trade.strat,
      note: trade.note,
      imageStorageIds: trade.imageStorageIds,
      imageUrls: trade.imageUrls,
      shotStorageId: trade.shotStorageId,
      shotUrl: trade.shotUrl,
      f: trade.f,
      createdAt: now,
      updatedAt: now,
    });

    const owner = await ctx.db.get(userId);
    if (owner) {
      await ctx.db.patch(userId, { tradeCount: (owner.tradeCount ?? 0) + 1 });
    }

    return clientId;
  },
});

export const deleteTrade = mutation({
  args: {
    accountName: v.string(),
    clientId: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { accountName, clientId }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const account = await requireOwnedAccount(ctx, userId, accountName);
    const target = await ctx.db
      .query("trades")
      .withIndex("by_user_account_clientId", (q) =>
        q.eq("userId", userId).eq("accountId", account._id).eq("clientId", clientId)
      )
      .first();
    if (!target) return null;

    await deleteStorageIds(ctx, [
      ...(target.imageStorageIds || []),
      target.shotStorageId,
    ]);
    await ctx.db.delete(target._id);
    const owner = await ctx.db.get(userId);
    if (owner) {
      await ctx.db.patch(userId, {
        tradeCount: Math.max(0, (owner.tradeCount ?? 1) - 1),
      });
    }
    return null;
  },
});

export const appendTrades = mutation({
  args: {
    accountName: v.string(),
    trades: v.array(vTradeInput),
    brokerPatch: v.optional(vBrokerConfig),
  },
  returns: v.object({ imported: v.number(), skipped: v.number() }),
  handler: async (ctx, { accountName, trades, brokerPatch }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const access = await resolveEffectiveAccess(ctx, userId);
    assertMinPlan(
      access.plan,
      "plus",
      "Impor riwayat trade CSV/HTML tersedia di paket Plus & Pro."
    );
    const account = await requireOwnedAccount(ctx, userId, accountName);
    const now = Date.now();

    const existing = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", userId).eq("accountId", account._id)
      )
      .collect();

    const seenBids = new Set(existing.map((t) => t.bid).filter((b): b is string => Boolean(b)));
    let nextClientId = existing.reduce((m, t) => Math.max(m, t.clientId), 0) + 1;
    let imported = 0;
    let skipped = 0;

    for (const tr of trades) {
      assertFiniteTradeNumbers(tr);
      if (tr.bid) {
        if (seenBids.has(tr.bid)) {
          skipped++;
          continue;
        }
        seenBids.add(tr.bid);
      }

      const assignedId = nextClientId++;
      await ctx.db.insert("trades", {
        userId,
        accountId: account._id,
        clientId: assignedId,
        bid: tr.bid,
        src: tr.src,
        sym: tr.sym.trim().toUpperCase(),
        dir: tr.dir,
        date: tr.date,
        entry: tr.entry,
        exit: tr.exit,
        sl: tr.sl,
        tp: tr.tp,
        pnl: tr.pnl,
        rr: tr.rr,
        lot: tr.lot,
        sess: tr.sess,
        emo: tr.emo,
        conf: tr.conf,
        strat: tr.strat,
        note: tr.note,
        imageStorageIds: tr.imageStorageIds,
        imageUrls: tr.imageUrls,
        shotStorageId: tr.shotStorageId,
        shotUrl: tr.shotUrl,
        f: tr.f,
        createdAt: now,
        updatedAt: now,
      });
      imported++;
    }

    if (imported > 0) {
      const owner = await ctx.db.get(userId);
      if (owner) {
        await ctx.db.patch(userId, {
          tradeCount: (owner.tradeCount ?? 0) + imported,
        });
      }
    }

    if (brokerPatch) {
      await ctx.db.patch(account._id, {
        br: brokerPatch,
        updatedAt: now,
      });
    }

    return { imported, skipped };
  },
});

export const wipeAllUserData = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();

    const [accounts, trades, notes, psyLogs, rules, userNews] = await Promise.all([
      ctx.db.query("tradingAccounts").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
      ctx.db
        .query("trades")
        .withIndex("by_user_date", (q) => q.eq("userId", user._id))
        .collect(),
      ctx.db.query("notes").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
      ctx.db.query("psychologyLogs").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
      ctx.db.query("strategyRules").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
      ctx.db.query("economicNews").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
    ]);

    const storageIds: (Id<"_storage"> | undefined)[] = [
      ...trades.flatMap((t) => [...(t.imageStorageIds || []), t.shotStorageId]),
      ...notes.flatMap((n) => n.imageStorageIds || []),
    ];
    await deleteStorageIds(ctx, storageIds);

    await Promise.all([
      ...trades.map((d) => ctx.db.delete(d._id)),
      ...notes.map((d) => ctx.db.delete(d._id)),
      ...psyLogs.map((d) => ctx.db.delete(d._id)),
      ...rules.map((d) => ctx.db.delete(d._id)),
      ...userNews.map((d) => ctx.db.delete(d._id)),
      ...accounts.map((d) => ctx.db.delete(d._id)),
    ]);

    await ctx.db.insert("tradingAccounts", {
      userId: user._id,
      name: "My Account",
      bal: 10000,
      dd: 1000,
      ddd: 0,
      type: "Personal Account",
      ddType: "static",
      target: 0,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(user._id, {
      activeAccountName: "My Account",
      currency: "USD",
      tradeCount: 0,
      updatedAt: now,
    });
    return null;
  },
});

export type WorkspaceTradeRow = Doc<"trades">;
