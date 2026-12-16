import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

export const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
export const DEFAULT_ACCOUNT_NAME = "My Account";

export const DEFAULT_SERVER_SETTINGS = () => ({
  dir: "Buy" as const,
  sess: "London",
  emo: "Disciplined",
  start: "dashboard",
  hide: 0,
  tz: "Asia/Jakarta",
  df: "DD/MM/YYYY",
  nt: { dd: 1, tg: 1, cf: 1 },
});

export function normalizeEmail(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : undefined;
}

export function deriveDisplayName(email?: string): string {
  if (!email) return "Trader";
  const prefix = email.split("@")[0] || "Trader";
  const cleaned = prefix.replace(/[._-]+/g, " ").trim();
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase()) || "Trader";
}

export function sanitizeUsernameBase(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : `trader_${cleaned || "fx"}`.slice(0, 20);
}

export async function allocateUniqueUsername(
  ctx: Pick<MutationCtx, "db">,
  seed: string
): Promise<string> {
  const base = sanitizeUsernameBase(seed);
  const direct = await ctx.db
    .query("users")
    .withIndex("by_username", (q) => q.eq("username", base))
    .first();
  if (!direct) return base;

  for (let i = 1; i <= 25; i++) {
    const candidate = `${base.slice(0, 16)}_${i}`;
    const clash = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", candidate))
      .first();
    if (!clash) return candidate;
  }
  return `trader_${Date.now().toString(36).slice(-6)}`;
}

export async function ensureInitialWorkspaceForUser(
  ctx: Pick<MutationCtx, "db">,
  userId: Id<"users">,
  now = Date.now()
): Promise<void> {
  const existingAccount = await ctx.db
    .query("tradingAccounts")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  if (!existingAccount) {
    await ctx.db.insert("tradingAccounts", {
      userId,
      name: DEFAULT_ACCOUNT_NAME,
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
  }

  const existingSub = await ctx.db
    .query("subscriptions")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();

  if (!existingSub) {
    await ctx.db.insert("subscriptions", {
      userId,
      planId: "free",
      bill: "month",
      status: "trial",
      since: now,
      trialEndsAt: now + TRIAL_DURATION_MS,
      updatedAt: now,
    });
  }
}
