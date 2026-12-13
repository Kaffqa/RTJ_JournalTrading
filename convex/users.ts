import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import {
  deleteStorageIds,
  isBootstrapAdminEmail,
  requireUserDoc,
  requireUserId,
} from "./lib/authGuard";
import { assertMinPlan, resolveEffectiveAccess } from "./lib/planGuard";
import {
  DEFAULT_ACCOUNT_NAME,
  DEFAULT_SERVER_SETTINGS,
  ensureInitialWorkspaceForUser,
  sanitizeUsernameBase,
} from "./lib/defaults";
import { vAppSettings } from "./schema";

export const getViewerBundle = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const user = await ctx.db.get(userId);
    if (!user) return null;

    const avatarStorageUrl = user.avatarStorageId
      ? await ctx.storage.getUrl(user.avatarStorageId)
      : null;

    const now = Date.now();
    const isBootstrapAdmin = isBootstrapAdminEmail(user.email);
    const effectiveRole =
      user.role === "SUPER_ADMIN" || isBootstrapAdmin
        ? ("SUPER_ADMIN" as const)
        : ("USER" as const);

    const [access, sysSettings, activeAnnouncements] = await Promise.all([
      resolveEffectiveAccess(ctx, userId, user.createdAt, now),
      ctx.db
        .query("systemSettings")
        .withIndex("by_key", (q) => q.eq("key", "global"))
        .first(),
      ctx.db
        .query("systemAnnouncements")
        .withIndex("by_active", (q) => q.eq("isActive", true))
        .collect(),
    ]);

    const effectivePlan = effectiveRole === "SUPER_ADMIN" ? "pro" : access.plan;
    const effectiveBill = effectiveRole === "SUPER_ADMIN" ? "life" : access.bill;
    const effectiveLifetime =
      effectiveRole === "SUPER_ADMIN" ? true : access.isLifetimeActive;

    const matchingAnnouncements = activeAnnouncements
      .filter((a) => {
        if (a.startsAt && a.startsAt > now) return false;
        if (a.endsAt && a.endsAt < now) return false;
        if (!a.targetPlans.length || a.targetPlans.includes("all")) return true;
        return a.targetPlans.includes(effectivePlan);
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const topAnnouncement = matchingAnnouncements[0] || null;

    return {
      user: {
        id: user._id,
        name: user.name || "",
        username: user.username || "",
        email: user.email || "",
        emailVerified: Boolean(user.emailVerified),
        requireEmailVerification: Boolean(user.requireEmailVerification && !user.emailVerified),
        role: effectiveRole,
        isSuspended: Boolean(user.isSuspended),
        suspendReason: user.suspendReason || "",
        hasPassword: Boolean(user.hasPassword),
        provider: user.hasPassword ? ("email" as const) : ("google" as const),
        avatarUrl: avatarStorageUrl || user.image || "",
        avatarStorageId: user.avatarStorageId || null,
        avatarStorageUrl: avatarStorageUrl || null,
      },
      preferences: {
        cur: user.currency,
        country: user.country,
        theme: user.theme,
        lang: user.language,
        activeAccountName: user.activeAccountName || DEFAULT_ACCOUNT_NAME,
      },
      settings: {
        ...user.settings,
        plan: effectivePlan,
        bill: effectiveBill,
        since: access.since,
        trialEndsAt: access.trialEndsAt,
        currentPeriodEnd: effectiveRole === "SUPER_ADMIN" ? null : access.currentPeriodEnd,
        isTrialActive: access.isTrialActive,
        isLifetimeActive: effectiveLifetime,
        subStatus: effectiveRole === "SUPER_ADMIN" ? "active" : access.subStatus,
      },
      customChips: user.customChips || {},
      customNoteTags: user.customNoteTags || [],
      system: {
        maintenanceMode: Boolean(sysSettings?.maintenanceMode),
        maintenanceMessage:
          sysSettings?.maintenanceMessage ||
          "Sistem sedang dalam pemeliharaan terjadwal. Silakan kembali beberapa saat lagi.",
        supportOnline: sysSettings?.supportOnline ?? true,
        supportHoursText: sysSettings?.supportHoursText || "Senin - Minggu · 09:00 - 21:00 WIB",
        announcement: topAnnouncement
          ? {
              id: topAnnouncement._id,
              title: topAnnouncement.title,
              message: topAnnouncement.message,
              variant: topAnnouncement.variant,
              ctaLabel: topAnnouncement.ctaLabel || "",
              ctaAction: topAnnouncement.ctaAction,
              ctaUrl: topAnnouncement.ctaUrl || "",
            }
          : null,
      },
    };
  },
});

export const ensureWorkspaceInitialized = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const now = Date.now();
    await ensureInitialWorkspaceForUser(ctx, userId, now);
    const user = await ctx.db.get(userId);
    if (user) {
      const patch: Record<string, unknown> = { lastSignInAt: now };
      if (user.role !== "SUPER_ADMIN" && isBootstrapAdminEmail(user.email)) {
        patch.role = "SUPER_ADMIN";
        patch.updatedAt = now;
      }
      await ctx.db.patch(userId, patch);
    }
    return null;
  },
});

export const updatePreferences = mutation({
  args: {
    cur: v.optional(v.string()),
    country: v.optional(v.string()),
    theme: v.optional(v.union(v.literal("dark"), v.literal("light"))),
    lang: v.optional(v.union(v.literal("id"), v.literal("en"))),
    activeAccountName: v.optional(v.string()),
    name: v.optional(v.string()),
    username: v.optional(v.string()),
    avatarStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    clearAvatar: v.optional(v.boolean()),
    tz: v.optional(v.string()),
    df: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUserDoc(ctx);
    const patch: Record<string, unknown> = { updatedAt: Date.now() };

    if (args.cur !== undefined) patch.currency = args.cur;
    if (args.country !== undefined) patch.country = args.country;
    if (args.theme !== undefined) patch.theme = args.theme;
    if (args.lang !== undefined) patch.language = args.lang;
    if (args.name !== undefined) patch.name = args.name.trim().slice(0, 80);

    if (args.username !== undefined && args.username.trim()) {
      const candidate = sanitizeUsernameBase(args.username);
      if (candidate !== user.username) {
        const clash = await ctx.db
          .query("users")
          .withIndex("by_username", (q) => q.eq("username", candidate))
          .first();
        if (clash && clash._id !== user._id) {
          throw new ConvexError({
            code: "USERNAME_TAKEN",
            message: "Username sudah dipakai trader lain.",
          });
        }
        patch.username = candidate;
      }
    }

    if (args.activeAccountName !== undefined) {
      const owned = await ctx.db
        .query("tradingAccounts")
        .withIndex("by_user_name", (q) =>
          q.eq("userId", user._id).eq("name", args.activeAccountName!)
        )
        .first();
      if (owned) {
        patch.activeAccountName = owned.name;
      }
    }

    if (args.clearAvatar || args.avatarStorageId === null) {
      if (user.avatarStorageId) {
        await deleteStorageIds(ctx, [user.avatarStorageId]);
      }
      patch.avatarStorageId = undefined;
      patch.image = undefined;
    } else if (args.avatarStorageId !== undefined) {
      if (user.avatarStorageId && user.avatarStorageId !== args.avatarStorageId) {
        await deleteStorageIds(ctx, [user.avatarStorageId]);
      }
      patch.avatarStorageId = args.avatarStorageId;
    }

    if (args.tz !== undefined || args.df !== undefined) {
      patch.settings = {
        ...user.settings,
        tz: args.tz ?? user.settings.tz,
        df: args.df ?? user.settings.df,
      };
    }

    await ctx.db.patch(user._id, patch);
    return null;
  },
});

export const updateSettings = mutation({
  args: {
    dir: v.optional(v.union(v.literal("Buy"), v.literal("Sell"))),
    sess: v.optional(v.string()),
    emo: v.optional(v.string()),
    start: v.optional(v.string()),
    hide: v.optional(v.number()),
    tz: v.optional(v.string()),
    df: v.optional(v.string()),
    nt: v.optional(
      v.object({
        dd: v.number(),
        tg: v.number(),
        cf: v.number(),
      })
    ),
  },
  returns: v.null(),
  handler: async (ctx, patch) => {
    const user = await requireUserDoc(ctx);
    const nextSettings = {
      ...user.settings,
      ...(patch.dir !== undefined ? { dir: patch.dir } : {}),
      ...(patch.sess !== undefined ? { sess: patch.sess } : {}),
      ...(patch.emo !== undefined ? { emo: patch.emo } : {}),
      ...(patch.start !== undefined ? { start: patch.start } : {}),
      ...(patch.hide !== undefined ? { hide: patch.hide } : {}),
      ...(patch.tz !== undefined ? { tz: patch.tz } : {}),
      ...(patch.df !== undefined ? { df: patch.df } : {}),
      nt: patch.nt ? { ...user.settings.nt, ...patch.nt } : user.settings.nt,
    };
    await ctx.db.patch(user._id, {
      settings: nextSettings,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const resetSettings = mutation({
  args: {},
  returns: vAppSettings,
  handler: async (ctx) => {
    const user = await requireUserDoc(ctx);
    const def = DEFAULT_SERVER_SETTINGS();
    await ctx.db.patch(user._id, {
      settings: def,
      updatedAt: Date.now(),
    });
    return def;
  },
});

const CHIP_KEYS = ["ex", "pb", "lq", "cf", "cm", "bn", "ps", "ng"] as const;

export const addCustomChip = mutation({
  args: {
    key: v.union(
      v.literal("ex"),
      v.literal("pb"),
      v.literal("lq"),
      v.literal("cf"),
      v.literal("cm"),
      v.literal("bn"),
      v.literal("ps"),
      v.literal("ng")
    ),
    value: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { key, value }) => {
    const clean = value.trim().slice(0, 64);
    if (!clean) return null;

    const user = await requireUserDoc(ctx);
    const current = user.customChips || {};
    const existingList = current[key] || [];
    if (existingList.includes(clean)) return null;

    const next = { ...current, [key]: [...existingList, clean] };
    // Verify key belongs to valid union list
    if (!CHIP_KEYS.includes(key)) return null;
    await ctx.db.patch(user._id, { customChips: next, updatedAt: Date.now() });
    return null;
  },
});

export const addCustomNoteTag = mutation({
  args: { tag: v.string() },
  returns: v.null(),
  handler: async (ctx, { tag }) => {
    const clean = tag.trim().slice(0, 40);
    if (!clean) return null;

    const user = await requireUserDoc(ctx);
    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt);
    assertMinPlan(
      access.plan,
      "plus",
      "Tag catatan kustom tersedia di paket Plus & Pro."
    );
    const current = user.customNoteTags || [];
    if (current.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      return null;
    }
    await ctx.db.patch(user._id, {
      customNoteTags: [...current, clean],
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const deleteMyAccountPermanently = mutation({
  args: {
    confirmText: v.string(),
  },
  returns: v.object({
    deleted: v.boolean(),
  }),
  handler: async (ctx, { confirmText }) => {
    const user = await requireUserDoc(ctx);

    if (confirmText.trim().toUpperCase() !== "HAPUS") {
      throw new ConvexError({
        code: "CONFIRMATION_REQUIRED",
        message: 'Ketik "HAPUS" untuk mengonfirmasi penghapusan akun permanen.',
      });
    }

    if (user.role === "SUPER_ADMIN" || isBootstrapAdminEmail(user.email)) {
      throw new ConvexError({
        code: "FORBIDDEN_SUPER_ADMIN_DELETE",
        message: "Akun Super Admin dilindungi dan tidak dapat dihapus secara mandiri.",
      });
    }

    const userId = user._id;
    const emailLower = (user.email || "").trim().toLowerCase();

    // 1. Delete trades per account & tradingAccounts
    const accounts = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    for (const acc of accounts) {
      const accTrades = await ctx.db
        .query("trades")
        .withIndex("by_user_account", (q) =>
          q.eq("userId", userId).eq("accountId", acc._id)
        )
        .collect();
      for (const t of accTrades) {
        await ctx.db.delete(t._id);
      }
      await ctx.db.delete(acc._id);
    }

    // 2. Delete personal workspace collections
    const [
      notes,
      psyLogs,
      rules,
      news,
      conns,
      syncLogs,
      supportMsgs,
      supportThreads,
      subs,
      grants,
      redemptions,
      files,
    ] = await Promise.all([
      ctx.db.query("notes").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("psychologyLogs").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("strategyRules").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("economicNews").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("brokerConnections").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("syncLogs").withIndex("by_user_createdAt", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("supportMessages").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("supportThreads").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("subscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("freeAccessGrants").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("promoRedemptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("userFiles").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
    ]);

    for (const row of [
      ...notes,
      ...psyLogs,
      ...rules,
      ...news,
      ...conns,
      ...syncLogs,
      ...supportMsgs,
      ...supportThreads,
      ...subs,
      ...grants,
      ...redemptions,
    ]) {
      await ctx.db.delete(row._id);
    }

    // 3. Delete uploaded storage blobs & file metadata
    const storageIds = [
      ...files.map((f) => f.storageId),
      ...(user.avatarStorageId ? [user.avatarStorageId] : []),
    ];
    if (storageIds.length > 0) {
      await deleteStorageIds(ctx, storageIds);
    }
    for (const f of files) {
      await ctx.db.delete(f._id);
    }

    // 4. Delete pending email OTPs for this email
    if (emailLower) {
      const [verifyOtps, resetOtps] = await Promise.all([
        ctx.db
          .query("emailOtps")
          .withIndex("by_email_purpose", (q) =>
            q.eq("email", emailLower).eq("purpose", "verify_email")
          )
          .collect(),
        ctx.db
          .query("emailOtps")
          .withIndex("by_email_purpose", (q) =>
            q.eq("email", emailLower).eq("purpose", "reset_password")
          )
          .collect(),
      ]);
      for (const otp of [...verifyOtps, ...resetOtps]) {
        await ctx.db.delete(otp._id);
      }
    }

    // 5. Revoke all active auth sessions across devices (best-effort)
    try {
      const sessions = (await ctx.runQuery(components.auth.public.listSessions, {
        userId,
      })) as Array<{ _id?: string; id?: string }>;
      const sessionIds = sessions
        .map((s) => s._id || s.id || "")
        .filter(Boolean);
      if (sessionIds.length > 0) {
        await ctx.runMutation(components.auth.public.revokeSessions, {
          sessionIds,
        });
      }
    } catch {
      // Ignore if auth component is unavailable in isolated test runtime
    }

    // Note: `payments` & `invoices` rows are intentionally preserved for Midtrans/Admin accounting.
    await ctx.db.delete(userId);
    return { deleted: true };
  },
});
