import { v } from "convex/values";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { internalMutation } from "./_generated/server";
import { isBootstrapAdminEmail } from "./lib/authGuard";
import {
  allocateUniqueUsername,
  DEFAULT_ACCOUNT_NAME,
  DEFAULT_SERVER_SETTINGS,
  deriveDisplayName,
  ensureInitialWorkspaceForUser,
  normalizeEmail,
} from "./lib/defaults";

export const vEmailPasswordProfile = v.object({
  email: v.string(),
  name: v.string(),
  username: v.optional(v.string()),
});

export const createUserGoogle = internalMutation({
  args: {
    method: v.object({
      name: v.literal("google"),
      profile: vGoogleProfile,
    }),
  },
  returns: v.id("users"),
  handler: async (ctx, { method }) => {
    const now = Date.now();
    const email = normalizeEmail(method.profile.email);

    // Auto-link verified Google email to an existing account so users who forgot
    // their password can sign back into the same trading workspace via Google.
    if (email && method.profile.emailVerified) {
      const existing = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, {
          emailVerified: true,
          requireEmailVerification: false,
          name: existing.name || method.profile.name,
          image: existing.image || method.profile.picture,
          updatedAt: now,
        });
        await ensureInitialWorkspaceForUser(ctx, existing._id, now);
        return existing._id;
      }
    }

    const displayName =
      (method.profile.name || "").trim() || deriveDisplayName(email);
    const username = await allocateUniqueUsername(
      ctx,
      displayName || email || "trader"
    );

    const userId = await ctx.db.insert("users", {
      name: displayName,
      username,
      email,
      emailVerified: method.profile.emailVerified,
      hasPassword: false,
      image: method.profile.picture,
      role: isBootstrapAdminEmail(email) ? "SUPER_ADMIN" : "USER",
      currency: "USD",
      country: "ID",
      theme: "dark",
      language: "id",
      activeAccountName: DEFAULT_ACCOUNT_NAME,
      settings: DEFAULT_SERVER_SETTINGS(),
      createdAt: now,
      updatedAt: now,
    });

    await ensureInitialWorkspaceForUser(ctx, userId, now);
    return userId;
  },
});

export const createUserEmailPassword = internalMutation({
  args: {
    method: v.object({
      name: v.literal("emailPassword"),
      profile: vEmailPasswordProfile,
    }),
  },
  returns: v.id("users"),
  handler: async (ctx, { method }) => {
    const now = Date.now();
    const email = normalizeEmail(method.profile.email);
    const username = method.profile.username
      ? await allocateUniqueUsername(ctx, method.profile.username)
      : await allocateUniqueUsername(ctx, method.profile.name || email || "trader");

    const isBootstrap = isBootstrapAdminEmail(email);
    const userId = await ctx.db.insert("users", {
      name: method.profile.name.trim() || deriveDisplayName(email),
      username,
      email,
      emailVerified: isBootstrap,
      requireEmailVerification: !isBootstrap,
      hasPassword: true,
      role: isBootstrap ? "SUPER_ADMIN" : "USER",
      currency: "USD",
      country: "ID",
      theme: "dark",
      language: "id",
      activeAccountName: DEFAULT_ACCOUNT_NAME,
      settings: DEFAULT_SERVER_SETTINGS(),
      createdAt: now,
      updatedAt: now,
    });

    await ensureInitialWorkspaceForUser(ctx, userId, now);
    return userId;
  },
});

export const onUserSignIn = internalMutation({
  args: {
    method: v.object({
      name: v.union(v.literal("google"), v.literal("emailPassword")),
      profile: v.any(),
    }),
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { method, userId }) => {
    const now = Date.now();
    const user = await ctx.db.get(userId);
    if (!user) return null;

    const patch: Partial<typeof user> = {
      lastSignInAt: now,
      updatedAt: now,
    };
    if (user.role !== "SUPER_ADMIN" && isBootstrapAdminEmail(user.email)) {
      patch.role = "SUPER_ADMIN";
    }
    if (method.name === "google" && method.profile) {
      if (method.profile.emailVerified) {
        patch.emailVerified = true;
      }
      if (!user.image && typeof method.profile.picture === "string") {
        patch.image = method.profile.picture;
      }
    }
    await ctx.db.patch(userId, patch);
    await ensureInitialWorkspaceForUser(ctx, userId, now);
    return null;
  },
});
