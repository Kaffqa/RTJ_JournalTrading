import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { deleteStorageIds, requireUserDoc } from "./lib/authGuard";
import {
  assertMinPlan,
  collectDistinctUserStrategies,
  FREE_STRATEGY_LIMIT,
  normalizeStrategyKey,
  resolveEffectiveAccess,
} from "./lib/planGuard";

const vNewsImpact = v.union(v.literal("High"), v.literal("Medium"), v.literal("Low"));

function sanitizeNoteHtmlServer(raw: string): string {
  return raw
    .replace(/<(script|iframe|object|embed|svg|math|style|form|meta|base|link)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|svg|math|style|form|meta|base|link)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(href|src|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi, '$1=""')
    .slice(0, 120_000);
}

export const saveNote = mutation({
  args: {
    clientId: v.optional(v.number()),
    title: v.string(),
    body: v.string(),
    bodyHtml: v.optional(v.string()),
    tags: v.array(v.string()),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageUrls: v.optional(v.array(v.string())),
    pin: v.number(),
    ts: v.optional(v.number()),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const userId = (await requireUserDoc(ctx))._id;
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, userId, now, now);
    const safeHtml = args.bodyHtml ? sanitizeNoteHtmlServer(args.bodyHtml) : undefined;

    const existing = args.clientId
      ? await ctx.db
          .query("notes")
          .withIndex("by_user_clientId", (q) =>
            q.eq("userId", userId).eq("clientId", args.clientId!)
          )
          .first()
      : null;

    if (access.plan === "free") {
      const existingTags = new Set((existing?.tags || []).map((t) => t.toLowerCase()));
      const hasNewTag = args.tags.some((t) => !existingTags.has(t.toLowerCase()));
      if (hasNewTag) {
        assertMinPlan(
          access.plan,
          "plus",
          "Tag pada Hybrid Notes tersedia di paket Plus & Pro."
        );
      }

      const existingSids = new Set((existing?.imageStorageIds || []).map(String));
      const existingUrls = new Set(existing?.imageUrls || []);
      const hasNewImage =
        (args.imageStorageIds || []).some((id) => !existingSids.has(String(id))) ||
        (args.imageUrls || []).some((u) => !existingUrls.has(u));
      if (hasNewImage) {
        assertMinPlan(
          access.plan,
          "plus",
          "Lampiran gambar pada Hybrid Notes tersedia di paket Plus & Pro."
        );
      }
    }

    if (existing) {
      const keep = new Set(args.imageStorageIds || []);
      const orphaned: Id<"_storage">[] = (existing.imageStorageIds || []).filter(
        (id) => !keep.has(id)
      );
      await deleteStorageIds(ctx, orphaned);

      await ctx.db.patch(existing._id, {
        title: args.title.slice(0, 200),
        body: args.body.slice(0, 60_000),
        bodyHtml: safeHtml,
        tags: args.tags,
        imageStorageIds: args.imageStorageIds,
        imageUrls: args.imageUrls,
        pin: args.pin ? 1 : 0,
        up: now,
      });
      return existing.clientId;
    }

    const clientId = args.clientId || now;
    await ctx.db.insert("notes", {
      userId,
      clientId,
      title: args.title.slice(0, 200),
      body: args.body.slice(0, 60_000),
      bodyHtml: safeHtml,
      tags: args.tags,
      imageStorageIds: args.imageStorageIds,
      imageUrls: args.imageUrls,
      pin: args.pin ? 1 : 0,
      ts: args.ts || now,
      up: now,
      cm: [],
    });
    return clientId;
  },
});

export const deleteNote = mutation({
  args: { clientId: v.number() },
  returns: v.null(),
  handler: async (ctx, { clientId }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const existing = await ctx.db
      .query("notes")
      .withIndex("by_user_clientId", (q) =>
        q.eq("userId", userId).eq("clientId", clientId)
      )
      .first();
    if (!existing) return null;

    await deleteStorageIds(ctx, existing.imageStorageIds || []);
    await ctx.db.delete(existing._id);
    return null;
  },
});

export const togglePinNote = mutation({
  args: { clientId: v.number() },
  returns: v.null(),
  handler: async (ctx, { clientId }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const existing = await ctx.db
      .query("notes")
      .withIndex("by_user_clientId", (q) =>
        q.eq("userId", userId).eq("clientId", clientId)
      )
      .first();
    if (!existing) return null;

    await ctx.db.patch(existing._id, {
      pin: existing.pin ? 0 : 1,
    });
    return null;
  },
});

export const addNoteComment = mutation({
  args: { clientId: v.number(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { clientId, text }) => {
    const clean = text.trim().slice(0, 2000);
    if (!clean) return null;

    const userId = (await requireUserDoc(ctx))._id;
    const existing = await ctx.db
      .query("notes")
      .withIndex("by_user_clientId", (q) =>
        q.eq("userId", userId).eq("clientId", clientId)
      )
      .first();
    if (!existing) return null;

    const now = Date.now();
    await ctx.db.patch(existing._id, {
      up: now,
      cm: [...existing.cm, { t: clean, ts: now }],
    });
    return null;
  },
});

export const deleteNoteComment = mutation({
  args: { clientId: v.number(), idx: v.number() },
  returns: v.null(),
  handler: async (ctx, { clientId, idx }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const existing = await ctx.db
      .query("notes")
      .withIndex("by_user_clientId", (q) =>
        q.eq("userId", userId).eq("clientId", clientId)
      )
      .first();
    if (!existing) return null;

    await ctx.db.patch(existing._id, {
      cm: existing.cm.filter((_, i) => i !== idx),
    });
    return null;
  },
});

export const addPsychologyLog = mutation({
  args: {
    clientId: v.optional(v.number()),
    date: v.string(),
    emo: v.string(),
    score: v.number(),
    revenge: v.boolean(),
    note: v.string(),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const userId = (await requireUserDoc(ctx))._id;
    const access = await resolveEffectiveAccess(ctx, userId);
    assertMinPlan(
      access.plan,
      "plus",
      "Psikologi Trading tersedia di paket Plus & Pro."
    );
    const clientId = args.clientId || Date.now();
    await ctx.db.insert("psychologyLogs", {
      userId,
      clientId,
      date: args.date,
      emo: args.emo,
      score: args.score,
      revenge: args.revenge,
      note: args.note.slice(0, 4000),
      createdAt: Date.now(),
    });
    return clientId;
  },
});

export const setStrategyRule = mutation({
  args: { strategyName: v.string(), rules: v.string() },
  returns: v.null(),
  handler: async (ctx, { strategyName, rules }) => {
    const cleanName = strategyName.trim().slice(0, 80);
    if (!cleanName) return null;

    const userId = (await requireUserDoc(ctx))._id;
    const access = await resolveEffectiveAccess(ctx, userId);
    const existing = await ctx.db
      .query("strategyRules")
      .withIndex("by_user_strategy", (q) =>
        q.eq("userId", userId).eq("strategyName", cleanName)
      )
      .first();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        rules: rules.slice(0, 10_000),
        updatedAt: now,
      });
    } else {
      if (access.plan === "free") {
        const key = normalizeStrategyKey(cleanName);
        if (key) {
          const distinct = await collectDistinctUserStrategies(ctx, userId);
          if (!distinct.has(key) && distinct.size >= FREE_STRATEGY_LIMIT) {
            throw new ConvexError({
              code: "PLAN_UPGRADE_REQUIRED",
              requiredPlan: "plus",
              message:
                "Paket Free dibatasi maksimal 5 strategi. Upgrade ke Plus untuk strategi tanpa batas.",
            });
          }
        }
      }
      await ctx.db.insert("strategyRules", {
        userId,
        strategyName: cleanName,
        rules: rules.slice(0, 10_000),
        updatedAt: now,
      });
    }
    return null;
  },
});

export const addNews = mutation({
  args: {
    date: v.string(),
    time: v.string(),
    cur: v.string(),
    ev: v.string(),
    imp: vNewsImpact,
    act: v.string(),
    fc: v.string(),
    pv: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = (await requireUserDoc(ctx))._id;
    const access = await resolveEffectiveAccess(ctx, userId);
    assertMinPlan(
      access.plan,
      "plus",
      "Economic News tersedia di paket Plus & Pro."
    );
    await ctx.db.insert("economicNews", {
      userId,
      date: args.date,
      time: args.time,
      cur: args.cur.toUpperCase(),
      ev: args.ev.slice(0, 160),
      imp: args.imp,
      act: args.act,
      fc: args.fc,
      pv: args.pv,
    });
    return null;
  },
});

export const deleteNews = mutation({
  args: { date: v.string(), ev: v.string(), time: v.string() },
  returns: v.null(),
  handler: async (ctx, { date, ev, time }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const userItems = await ctx.db
      .query("economicNews")
      .withIndex("by_user_date", (q) => q.eq("userId", userId).eq("date", date))
      .collect();
    const match = userItems.find((n) => n.ev === ev && n.time === time);
    if (match) {
      await ctx.db.delete(match._id);
    }
    return null;
  },
});

export const importNewsArray = mutation({
  args: {
    items: v.array(
      v.object({
        date: v.string(),
        time: v.string(),
        cur: v.string(),
        ev: v.string(),
        imp: vNewsImpact,
        act: v.string(),
        fc: v.string(),
        pv: v.string(),
      })
    ),
  },
  returns: v.number(),
  handler: async (ctx, { items }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const access = await resolveEffectiveAccess(ctx, userId);
    assertMinPlan(
      access.plan,
      "plus",
      "Impor Economic News tersedia di paket Plus & Pro."
    );
    let count = 0;
    for (const n of items) {
      if (!n.date || !n.ev) continue;
      await ctx.db.insert("economicNews", {
        userId,
        date: n.date,
        time: n.time,
        cur: n.cur.toUpperCase(),
        ev: n.ev.slice(0, 160),
        imp: n.imp,
        act: n.act,
        fc: n.fc,
        pv: n.pv,
      });
      count++;
    }
    return count;
  },
});
