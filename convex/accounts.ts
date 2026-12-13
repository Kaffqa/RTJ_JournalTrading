import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { deleteStorageIds, requireOwnedAccount, requireUserDoc, requireUserId } from "./lib/authGuard";
import { assertMinPlan, getAccountLimit, resolveEffectiveAccess } from "./lib/planGuard";
import { vBrokerConfig } from "./schema";

const vAccountType = v.union(
  v.literal("Funded Account"),
  v.literal("Evaluation"),
  v.literal("Personal Account"),
  v.literal("Demo")
);
const vDrawdownType = v.union(v.literal("static"), v.literal("trailing"));

export const listAccounts = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const accounts = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    return accounts.sort((a, b) => a.sortOrder - b.sortOrder);
  },
});

export const saveAccount = mutation({
  args: {
    oldName: v.optional(v.union(v.string(), v.null())),
    newName: v.string(),
    bal: v.number(),
    dd: v.number(),
    ddd: v.optional(v.number()),
    type: vAccountType,
    ddType: vDrawdownType,
    target: v.number(),
    br: v.optional(vBrokerConfig),
  },
  returns: v.id("tradingAccounts"),
  handler: async (ctx, args) => {
    const user = await requireUserDoc(ctx);
    const cleanName = args.newName.trim().slice(0, 60);
    if (!cleanName) {
      throw new ConvexError({ code: "INVALID_NAME", message: "Nama akun wajib diisi." });
    }
    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);

    if (args.oldName) {
      const existing = await requireOwnedAccount(ctx, user._id, args.oldName);
      if (args.br !== undefined && !existing.br) {
        assertMinPlan(
          access.plan,
          "plus",
          "Integrasi broker tersedia di paket Plus & Pro."
        );
      }
      if (args.oldName !== cleanName) {
        const collision = await ctx.db
          .query("tradingAccounts")
          .withIndex("by_user_name", (q) => q.eq("userId", user._id).eq("name", cleanName))
          .first();
        if (collision && collision._id !== existing._id) {
          throw new ConvexError({
            code: "ACCOUNT_EXISTS",
            message: `Akun "${cleanName}" sudah ada.`,
          });
        }
      }

      await ctx.db.patch(existing._id, {
        name: cleanName,
        bal: args.bal,
        dd: args.dd,
        ddd: args.ddd,
        type: args.type,
        ddType: args.ddType,
        target: args.target,
        ...(args.br !== undefined ? { br: args.br } : {}),
        updatedAt: now,
      });

      if (user.activeAccountName === args.oldName && cleanName !== args.oldName) {
        await ctx.db.patch(user._id, {
          activeAccountName: cleanName,
          updatedAt: now,
        });
      }
      return existing._id;
    }

    const existingSameName = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user_name", (q) => q.eq("userId", user._id).eq("name", cleanName))
      .first();

    if (existingSameName) {
      if (args.br !== undefined && !existingSameName.br) {
        assertMinPlan(
          access.plan,
          "plus",
          "Integrasi broker tersedia di paket Plus & Pro."
        );
      }
      await ctx.db.patch(existingSameName._id, {
        bal: args.bal,
        dd: args.dd,
        ddd: args.ddd,
        type: args.type,
        ddType: args.ddType,
        target: args.target,
        ...(args.br !== undefined ? { br: args.br } : {}),
        updatedAt: now,
      });
      await ctx.db.patch(user._id, {
        activeAccountName: cleanName,
        updatedAt: now,
      });
      return existingSameName._id;
    }

    const all = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const limit = getAccountLimit(access.plan);
    if (all.length >= limit) {
      const requiredPlan = access.plan === "free" ? "plus" : "pro";
      throw new ConvexError({
        code: "PLAN_UPGRADE_REQUIRED",
        requiredPlan,
        message:
          access.plan === "free"
            ? "Paket Free dibatasi 1 akun trading. Upgrade ke Plus (hingga 3 akun) atau Pro (tanpa batas)."
            : "Paket Plus dibatasi 3 akun trading. Upgrade ke Pro untuk akun tanpa batas.",
      });
    }
    if (args.br !== undefined) {
      assertMinPlan(
        access.plan,
        "plus",
        "Integrasi broker tersedia di paket Plus & Pro."
      );
    }
    const maxSort = all.reduce((m, a) => Math.max(m, a.sortOrder), -1);

    const newId = await ctx.db.insert("tradingAccounts", {
      userId: user._id,
      name: cleanName,
      bal: args.bal,
      dd: args.dd,
      ddd: args.ddd,
      type: args.type,
      ddType: args.ddType,
      target: args.target,
      br: args.br,
      sortOrder: maxSort + 1,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(user._id, {
      activeAccountName: cleanName,
      updatedAt: now,
    });
    return newId;
  },
});

export const deleteAccount = mutation({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (ctx, { name }) => {
    const user = await requireUserDoc(ctx);
    const accounts = await ctx.db
      .query("tradingAccounts")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();

    if (accounts.length < 2) {
      throw new ConvexError({
        code: "LAST_ACCOUNT",
        message: "Minimal 1 akun trading harus dipertahankan.",
      });
    }

    const target = accounts.find((a) => a.name === name);
    if (!target) {
      throw new ConvexError({
        code: "ACCOUNT_NOT_FOUND",
        message: `Akun "${name}" tidak ditemukan.`,
      });
    }

    const trades = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", user._id).eq("accountId", target._id)
      )
      .collect();

    const toDeleteStorage = trades.flatMap((t) => [
      ...(t.imageStorageIds || []),
      t.shotStorageId,
    ]);
    await deleteStorageIds(ctx, toDeleteStorage);
    await Promise.all(trades.map((t) => ctx.db.delete(t._id)));
    await ctx.db.delete(target._id);

    const remaining = accounts
      .filter((a) => a._id !== target._id)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const userPatch: { activeAccountName?: string; tradeCount?: number; updatedAt: number } = {
      updatedAt: Date.now(),
    };
    if (user.activeAccountName === name && remaining[0]) {
      userPatch.activeAccountName = remaining[0].name;
    }
    if (trades.length > 0) {
      const freshUser = await ctx.db.get(user._id);
      if (freshUser) {
        userPatch.tradeCount = Math.max(0, (freshUser.tradeCount ?? trades.length) - trades.length);
      }
    }
    if (userPatch.activeAccountName !== undefined || userPatch.tradeCount !== undefined) {
      await ctx.db.patch(user._id, userPatch);
    }
    return null;
  },
});

export const resetAccountTrades = mutation({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (ctx, { name }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const target = await requireOwnedAccount(ctx, userId, name);
    const trades = await ctx.db
      .query("trades")
      .withIndex("by_user_account", (q) =>
        q.eq("userId", userId).eq("accountId", target._id)
      )
      .collect();

    const storageIds = trades.flatMap((t) => [
      ...(t.imageStorageIds || []),
      t.shotStorageId,
    ]);
    await deleteStorageIds(ctx, storageIds);
    await Promise.all(trades.map((t) => ctx.db.delete(t._id)));
    if (trades.length > 0) {
      const owner = await ctx.db.get(userId);
      if (owner) {
        await ctx.db.patch(userId, {
          tradeCount: Math.max(0, (owner.tradeCount ?? trades.length) - trades.length),
        });
      }
    }
    return null;
  },
});

export const updateBrokerConfig = mutation({
  args: {
    accountName: v.string(),
    br: v.optional(vBrokerConfig),
    clearBroker: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { accountName, br, clearBroker }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const target = await requireOwnedAccount(ctx, userId, accountName);
    await ctx.db.patch(target._id, {
      br: clearBroker ? undefined : br,
      updatedAt: Date.now(),
    });
    return null;
  },
});
