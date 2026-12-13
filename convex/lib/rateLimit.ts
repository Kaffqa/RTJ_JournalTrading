import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";

export async function enforceRateLimit(
  ctx: Pick<MutationCtx, "db">,
  params: {
    key: string;
    maxRequests: number;
    windowMs: number;
    errorMessage?: string;
    now?: number;
  }
): Promise<{ allowed: boolean; remaining: number }> {
  const now = params.now ?? Date.now();
  const existing = await ctx.db
    .query("rateLimits")
    .withIndex("by_key", (q) => q.eq("key", params.key))
    .first();

  if (!existing) {
    await ctx.db.insert("rateLimits", {
      key: params.key,
      windowStart: now,
      count: 1,
    });
    return { allowed: true, remaining: Math.max(0, params.maxRequests - 1) };
  }

  if (now - existing.windowStart >= params.windowMs) {
    await ctx.db.patch(existing._id, {
      windowStart: now,
      count: 1,
    });
    return { allowed: true, remaining: Math.max(0, params.maxRequests - 1) };
  }

  if (existing.count >= params.maxRequests) {
    if (params.errorMessage) {
      throw new ConvexError({
        code: "RATE_LIMITED",
        message: params.errorMessage,
      });
    }
    return { allowed: false, remaining: 0 };
  }

  const nextCount = existing.count + 1;
  await ctx.db.patch(existing._id, { count: nextCount });
  return {
    allowed: true,
    remaining: Math.max(0, params.maxRequests - nextCount),
  };
}
