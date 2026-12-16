import { ConvexError } from "convex/values";
import type { GenericQueryCtx } from "convex/server";
import type { DataModel, Id } from "../_generated/dataModel";
import { isBootstrapAdminEmail } from "./authGuard";

export type PlanTier = "free" | "plus" | "pro";
export type BillingCycle = "month" | "year" | "life";
export type EffectiveSubStatus = "active" | "expired" | "canceled";

export const PLAN_RANK: Record<PlanTier, number> = {
  free: 0,
  plus: 1,
  pro: 2,
};

export const FREE_ACCOUNT_LIMIT = 1;
export const PLUS_ACCOUNT_LIMIT = 3;
export const FREE_STRATEGY_LIMIT = 5;

export function hasMinPlan(current: PlanTier, required: PlanTier): boolean {
  return PLAN_RANK[current] >= PLAN_RANK[required];
}

export function getAccountLimit(plan: PlanTier): number {
  if (plan === "pro") return Number.POSITIVE_INFINITY;
  if (plan === "plus") return PLUS_ACCOUNT_LIMIT;
  return FREE_ACCOUNT_LIMIT;
}

export function getStrategyLimit(plan: PlanTier): number {
  return plan === "free" ? FREE_STRATEGY_LIMIT : Number.POSITIVE_INFINITY;
}

export function normalizeStrategyKey(raw: string | undefined | null): string {
  const clean = (raw || "").trim().toLowerCase();
  if (!clean || clean === "unassigned") return "";
  return clean;
}

export interface EffectiveAccessInfo {
  plan: PlanTier;
  bill: BillingCycle;
  since: number;
  trialEndsAt: number;
  currentPeriodEnd: number | null;
  isTrialActive: boolean;
  isLifetimeActive: boolean;
  subStatus: EffectiveSubStatus;
  hasLiveGrant: boolean;
}

export async function resolveEffectiveAccess(
  ctx: Pick<GenericQueryCtx<DataModel>, "db">,
  userId: Id<"users">,
  fallbackCreatedAt = Date.now(),
  now = Date.now()
): Promise<EffectiveAccessInfo> {
  const [user, subscription, grants] = await Promise.all([
    ctx.db.get(userId),
    ctx.db
      .query("subscriptions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first(),
    ctx.db
      .query("freeAccessGrants")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect(),
  ]);

  if (user?.role === "SUPER_ADMIN" || isBootstrapAdminEmail(user?.email)) {
    return {
      plan: "pro",
      bill: "life",
      since: user?.createdAt ?? fallbackCreatedAt,
      trialEndsAt: 0,
      currentPeriodEnd: null,
      isTrialActive: false,
      isLifetimeActive: true,
      subStatus: "active",
      hasLiveGrant: false,
    };
  }

  let grantPlan: PlanTier = "free";
  let grantLifetime = false;
  let grantExpiry: number | null = null;
  let hasLiveGrant = false;

  for (const g of grants) {
    if (g.status !== "active") continue;
    if (g.expirationDate !== undefined && g.expirationDate <= now) continue;
    hasLiveGrant = true;
    if (PLAN_RANK[g.planId] > PLAN_RANK[grantPlan]) {
      grantPlan = g.planId;
      grantExpiry = g.expirationDate ?? null;
      grantLifetime = g.planId === "pro" && g.expirationDate === undefined;
    } else if (g.planId === "pro" && g.expirationDate === undefined) {
      grantLifetime = true;
    }
  }

  let paidPlan: PlanTier = "free";
  let paidLifetime = false;
  let subStatus: EffectiveSubStatus = "active";
  let currentPeriodEnd: number | null = subscription?.currentPeriodEnd ?? null;
  let isTrialActive = false;
  const trialEndsAt = subscription?.trialEndsAt ?? 0;

  if (subscription) {
    if (subscription.status === "canceled") {
      subStatus = "canceled";
    } else if (subscription.status === "expired") {
      subStatus = "expired";
    } else if (subscription.status === "active" && subscription.planId !== "free") {
      const isLife = subscription.bill === "life";
      const isPeriodValid =
        isLife || !subscription.currentPeriodEnd || subscription.currentPeriodEnd > now;
      if (isPeriodValid) {
        paidPlan = subscription.planId;
        paidLifetime = subscription.planId === "pro" && isLife;
        subStatus = "active";
        currentPeriodEnd = isLife ? null : subscription.currentPeriodEnd ?? null;
      } else {
        paidPlan = "free";
        subStatus = "expired";
      }
    } else if (subscription.status === "trial" && trialEndsAt > now) {
      // 14-Day Pro Reverse Trial: full Pro access until trialEndsAt
      paidPlan = "pro";
      isTrialActive = true;
      subStatus = "active";
      currentPeriodEnd = trialEndsAt;
    } else {
      // Expired trial or Pure Free row
      paidPlan = "free";
      subStatus = "active";
      currentPeriodEnd = null;
    }
  }

  const effectivePlan: PlanTier =
    PLAN_RANK[grantPlan] >= PLAN_RANK[paidPlan] ? grantPlan : paidPlan;

  const isEffectiveTrial = isTrialActive && !hasLiveGrant && effectivePlan === "pro";

  const effectivePeriodEnd =
    effectivePlan === "free"
      ? null
      : PLAN_RANK[grantPlan] > PLAN_RANK[paidPlan]
        ? grantExpiry
        : currentPeriodEnd;

  return {
    plan: effectivePlan,
    bill: subscription?.bill ?? "month",
    since: subscription?.since ?? fallbackCreatedAt,
    trialEndsAt: isEffectiveTrial ? trialEndsAt : 0,
    currentPeriodEnd: effectivePeriodEnd,
    isTrialActive: isEffectiveTrial,
    isLifetimeActive: paidLifetime || grantLifetime,
    subStatus: hasLiveGrant ? "active" : subStatus,
    hasLiveGrant,
  };
}

export function assertMinPlan(
  current: PlanTier,
  required: PlanTier,
  message: string
): void {
  if (!hasMinPlan(current, required)) {
    throw new ConvexError({
      code: "PLAN_UPGRADE_REQUIRED",
      requiredPlan: required,
      message,
    });
  }
}

export async function collectDistinctUserStrategies(
  ctx: Pick<GenericQueryCtx<DataModel>, "db">,
  userId: Id<"users">
): Promise<Set<string>> {
  const [rules, trades] = await Promise.all([
    ctx.db
      .query("strategyRules")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect(),
    ctx.db
      .query("trades")
      .withIndex("by_user_date", (q) => q.eq("userId", userId))
      .collect(),
  ]);

  const set = new Set<string>();
  for (const r of rules) {
    const k = normalizeStrategyKey(r.strategyName);
    if (k) set.add(k);
  }
  for (const t of trades) {
    const k = normalizeStrategyKey(t.strat);
    if (k) set.add(k);
  }
  return set;
}
