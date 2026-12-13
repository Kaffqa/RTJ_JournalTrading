import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUserDoc } from "./lib/authGuard";
import { vBrokerConfig, vCustomChipStore, vProTradeFields } from "./schema";

const vMigratedTrade = v.object({
  clientId: v.number(),
  bid: v.optional(v.string()),
  src: v.optional(
    v.union(v.literal("manual"), v.literal("csv"), v.literal("broker"), v.literal("voice"))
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

const vMigratedAccount = v.object({
  name: v.string(),
  bal: v.number(),
  dd: v.number(),
  ddd: v.optional(v.number()),
  type: v.union(
    v.literal("Funded Account"),
    v.literal("Evaluation"),
    v.literal("Personal Account"),
    v.literal("Demo")
  ),
  ddType: v.union(v.literal("static"), v.literal("trailing")),
  target: v.number(),
  br: v.optional(vBrokerConfig),
  trades: v.array(vMigratedTrade),
});

export const migrateLocalBundle = mutation({
  args: {
    accounts: v.array(vMigratedAccount),
    activeAccountName: v.optional(v.string()),
    cur: v.optional(v.string()),
    country: v.optional(v.string()),
    theme: v.optional(v.union(v.literal("dark"), v.literal("light"))),
    lang: v.optional(v.union(v.literal("id"), v.literal("en"))),
    profileAvatarStorageId: v.optional(v.id("_storage")),
    customChips: v.optional(vCustomChipStore),
    customNoteTags: v.optional(v.array(v.string())),
    notes: v.array(
      v.object({
        clientId: v.number(),
        title: v.string(),
        body: v.string(),
        bodyHtml: v.optional(v.string()),
        tags: v.array(v.string()),
        imageStorageIds: v.optional(v.array(v.id("_storage"))),
        imageUrls: v.optional(v.array(v.string())),
        pin: v.number(),
        ts: v.number(),
        up: v.number(),
        cm: v.array(v.object({ t: v.string(), ts: v.number() })),
      })
    ),
    psy: v.array(
      v.object({
        clientId: v.number(),
        date: v.string(),
        emo: v.string(),
        score: v.number(),
        revenge: v.boolean(),
        note: v.string(),
      })
    ),
    rules: v.array(v.object({ strategyName: v.string(), rules: v.string() })),
    news: v.array(
      v.object({
        date: v.string(),
        time: v.string(),
        cur: v.string(),
        ev: v.string(),
        imp: v.union(v.literal("High"), v.literal("Medium"), v.literal("Low")),
        act: v.string(),
        fc: v.string(),
        pv: v.string(),
      })
    ),
  },
  returns: v.object({
    accountsImported: v.number(),
    tradesImported: v.number(),
    notesImported: v.number(),
  }),
  handler: async (ctx, args) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();
    let accountsImported = 0;
    let tradesImported = 0;
    let notesImported = 0;

    const existingAccounts = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    let sortCursor = existingAccounts.reduce((m, a) => Math.max(m, a.sortOrder), -1) + 1;

    for (const accInput of args.accounts) {
      const cleanAccName = accInput.name.trim();
      if (!cleanAccName || cleanAccName === "Demo Prop 50K") continue;

      let accDoc = await ctx.db
        .query("tradingAccounts")
        .withIndex("by_user_name", (q) =>
          q.eq("userId", user._id).eq("name", cleanAccName)
        )
        .first();

      if (!accDoc) {
        const accId = await ctx.db.insert("tradingAccounts", {
          userId: user._id,
          name: cleanAccName,
          bal: accInput.bal,
          dd: accInput.dd,
          ddd: accInput.ddd,
          type: accInput.type,
          ddType: accInput.ddType,
          target: accInput.target,
          br: accInput.br,
          sortOrder: sortCursor++,
          createdAt: now,
          updatedAt: now,
        });
        accDoc = (await ctx.db.get(accId))!;
        accountsImported++;
      } else if (accInput.trades.length > 0 && accInput.bal !== 10000) {
        await ctx.db.patch(accDoc._id, {
          bal: accInput.bal,
          dd: accInput.dd,
          ddd: accInput.ddd,
          type: accInput.type,
          ddType: accInput.ddType,
          target: accInput.target,
          updatedAt: now,
        });
      }

      const existingTrades = await ctx.db
        .query("trades")
        .withIndex("by_user_account", (q) =>
          q.eq("userId", user._id).eq("accountId", accDoc!._id)
        )
        .collect();
      const seenBids = new Set(existingTrades.map((t) => t.bid).filter((b): b is string => Boolean(b)));
      const seenClientIds = new Set(existingTrades.map((t) => t.clientId));
      let nextClientId = existingTrades.reduce((m, t) => Math.max(m, t.clientId), 0) + 1;

      for (const tr of accInput.trades) {
        if (tr.bid && seenBids.has(tr.bid)) continue;
        if (tr.bid) seenBids.add(tr.bid);
        const cid = seenClientIds.has(tr.clientId) ? nextClientId++ : tr.clientId;
        seenClientIds.add(cid);
        if (cid >= nextClientId) nextClientId = cid + 1;

        await ctx.db.insert("trades", {
          userId: user._id,
          accountId: accDoc._id,
          clientId: cid,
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
        tradesImported++;
      }
    }

    if (tradesImported > 0) {
      const freshUser = await ctx.db.get(user._id);
      if (freshUser) {
        await ctx.db.patch(user._id, {
          tradeCount: (freshUser.tradeCount ?? 0) + tradesImported,
        });
      }
    }

    for (const n of args.notes) {
      if (n.tags.includes("DEMO")) continue;
      const clash = await ctx.db
        .query("notes")
        .withIndex("by_user_clientId", (q) =>
          q.eq("userId", user._id).eq("clientId", n.clientId)
        )
        .first();
      if (clash) continue;

      await ctx.db.insert("notes", {
        userId: user._id,
        clientId: n.clientId,
        title: n.title.slice(0, 200),
        body: n.body.slice(0, 60_000),
        bodyHtml: n.bodyHtml?.slice(0, 120_000),
        tags: n.tags,
        imageStorageIds: n.imageStorageIds,
        imageUrls: n.imageUrls,
        pin: n.pin ? 1 : 0,
        ts: n.ts,
        up: n.up,
        cm: n.cm,
      });
      notesImported++;
    }

    for (const p of args.psy) {
      const clash = await ctx.db
        .query("psychologyLogs")
        .withIndex("by_user_clientId", (q) =>
          q.eq("userId", user._id).eq("clientId", p.clientId)
        )
        .first();
      if (clash) continue;
      await ctx.db.insert("psychologyLogs", {
        userId: user._id,
        clientId: p.clientId,
        date: p.date,
        emo: p.emo,
        score: p.score,
        revenge: p.revenge,
        note: p.note.slice(0, 4000),
        createdAt: now,
      });
    }

    for (const r of args.rules) {
      const existingRule = await ctx.db
        .query("strategyRules")
        .withIndex("by_user_strategy", (q) =>
          q.eq("userId", user._id).eq("strategyName", r.strategyName)
        )
        .first();
      if (!existingRule) {
        await ctx.db.insert("strategyRules", {
          userId: user._id,
          strategyName: r.strategyName,
          rules: r.rules.slice(0, 10_000),
          updatedAt: now,
        });
      }
    }

    for (const item of args.news) {
      await ctx.db.insert("economicNews", {
        userId: user._id,
        date: item.date,
        time: item.time,
        cur: item.cur.toUpperCase(),
        ev: item.ev.slice(0, 160),
        imp: item.imp,
        act: item.act,
        fc: item.fc,
        pv: item.pv,
      });
    }

    const userPatch: Record<string, unknown> = { updatedAt: now };
    if (args.cur) userPatch.currency = args.cur;
    if (args.country) userPatch.country = args.country;
    if (args.theme) userPatch.theme = args.theme;
    if (args.lang) userPatch.language = args.lang;
    if (args.profileAvatarStorageId && !user.avatarStorageId) {
      userPatch.avatarStorageId = args.profileAvatarStorageId;
    }
    if (args.activeAccountName && args.activeAccountName !== "Demo Prop 50K") {
      const targetAcc = await ctx.db
        .query("tradingAccounts")
        .withIndex("by_user_name", (q) =>
          q.eq("userId", user._id).eq("name", args.activeAccountName!)
        )
        .first();
      if (targetAcc) userPatch.activeAccountName = targetAcc.name;
    }
    if (args.customChips) userPatch.customChips = args.customChips;
    if (args.customNoteTags) userPatch.customNoteTags = args.customNoteTags;

    await ctx.db.patch(user._id, userPatch);

    return { accountsImported, tradesImported, notesImported };
  },
});
