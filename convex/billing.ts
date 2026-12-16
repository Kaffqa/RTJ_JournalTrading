import { ConvexError, v } from "convex/values";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { requireUserDoc, requireUserId } from "./lib/authGuard";
import { enforceRateLimit } from "./lib/rateLimit";
import {
  PLAN_RANK,
  resolveEffectiveAccess,
  type BillingCycle,
} from "./lib/planGuard";
import {
  renderExpiryReminderEmail,
  renderPaymentReceiptEmail,
} from "./lib/emailTemplates";
import { getAuthUserId } from "@convex-dev/auth/server";

export type PaidPlanId = "plus" | "pro";
export type PaymentMethodId =
  | "qris"
  | "va_bca"
  | "va_mandiri"
  | "va_bni"
  | "va_bri"
  | "va_permata"
  | "gopay";

export const PLAN_PRICES_IDR: Record<PaidPlanId, Partial<Record<BillingCycle, number>>> = {
  plus: { month: 24999, year: 199000 },
  pro: { month: 49999, year: 399000, life: 999000 },
};

const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_PROMO_SEEDS = [
  {
    code: "FOUNDER699",
    discountType: "fixed" as const,
    discountValue: 300000,
    applicablePlans: ["pro"],
    applicableCycles: ["life"],
    maxUses: 100,
    maxUsesPerUser: 1,
    minTransactionAmount: 900000,
  },
];

function readEnv(key: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return (proc?.env?.[key] || "").trim();
}

function getMidtransApiBase(): { baseUrl: string; isProduction: boolean } {
  const isProduction = readEnv("MIDTRANS_IS_PRODUCTION").toLowerCase() === "true";
  return {
    baseUrl: isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com",
    isProduction,
  };
}

function resolveCanonicalPrice(planId: PaidPlanId, bill: BillingCycle): {
  effectiveBill: BillingCycle;
  originalAmount: number;
} {
  const effectiveBill: BillingCycle = planId === "plus" && bill === "life" ? "year" : bill;
  const price = PLAN_PRICES_IDR[planId][effectiveBill];
  if (!price) {
    throw new ConvexError({
      code: "INVALID_PLAN_CYCLE",
      message: "Kombinasi paket dan siklus pembayaran tidak valid.",
    });
  }
  return { effectiveBill, originalAmount: price };
}

function generateInvoiceNumber(now = Date.now()): string {
  const d = new Date(now);
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `RTJ-${ymd}-${rand}`;
}

function evaluatePromo(
  promo: Pick<
    Doc<"promoCodes">,
    | "code"
    | "discountType"
    | "discountValue"
    | "applicablePlans"
    | "applicableCycles"
    | "startDate"
    | "endDate"
    | "maxUses"
    | "currentUses"
    | "maxUsesPerUser"
    | "minTransactionAmount"
    | "isActive"
  >,
  userUsageCount: number,
  originalAmount: number,
  planId: PaidPlanId,
  bill: BillingCycle,
  now = Date.now()
): {
  valid: boolean;
  code: string;
  discountAmount: number;
  finalAmount: number;
  reason?: string;
} {
  if (!promo.isActive || promo.startDate > now || (promo.endDate && promo.endDate < now)) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: "Kode promo sudah tidak aktif atau berakhir.",
    };
  }
  if (promo.currentUses >= promo.maxUses) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: "Kuota kode promo ini sudah habis.",
    };
  }
  if (userUsageCount >= promo.maxUsesPerUser) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: "Anda sudah mencapai batas penggunaan kode promo ini.",
    };
  }
  if (!promo.applicablePlans.includes(planId)) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: "Kode promo tidak berlaku untuk paket yang dipilih.",
    };
  }
  if (!promo.applicableCycles.includes(bill)) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: "Kode promo tidak berlaku untuk siklus pembayaran ini.",
    };
  }
  if (originalAmount < promo.minTransactionAmount) {
    return {
      valid: false,
      code: promo.code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reason: `Minimal transaksi Rp${promo.minTransactionAmount.toLocaleString("id-ID")} untuk promo ini.`,
    };
  }

  const rawDiscount =
    promo.discountType === "percentage"
      ? Math.round((originalAmount * promo.discountValue) / 100)
      : promo.discountValue;
  const discountAmount = Math.max(0, Math.min(originalAmount - 1000, rawDiscount));
  return {
    valid: true,
    code: promo.code,
    discountAmount,
    finalAmount: Math.max(1000, originalAmount - discountAmount),
  };
}

const vPaidPlan = v.union(v.literal("plus"), v.literal("pro"));
const vBillCycle = v.union(v.literal("month"), v.literal("year"), v.literal("life"));
const vPaymentMethod = v.union(
  v.literal("qris"),
  v.literal("va_bca"),
  v.literal("va_mandiri"),
  v.literal("va_bni"),
  v.literal("va_bri"),
  v.literal("va_permata"),
  v.literal("gopay")
);

export const ensureDefaultPromoCodes = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    for (const seed of DEFAULT_PROMO_SEEDS) {
      const existing = await ctx.db
        .query("promoCodes")
        .withIndex("by_code", (q) => q.eq("code", seed.code))
        .first();
      if (!existing) {
        await ctx.db.insert("promoCodes", {
          ...seed,
          startDate: now - DAY_MS,
          currentUses: 0,
          isActive: true,
          createdAt: now,
        });
      }
    }
    return null;
  },
});

export const previewPromo = query({
  args: {
    rawCode: v.string(),
    planId: vPaidPlan,
    bill: vBillCycle,
  },
  handler: async (ctx, { rawCode, planId, bill }) => {
    const userId = await getAuthUserId(ctx);
    const { effectiveBill, originalAmount } = resolveCanonicalPrice(planId, bill);
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      return {
        valid: false,
        code: "",
        discountAmount: 0,
        finalAmount: originalAmount,
        reason: "Masukkan kode promo terlebih dahulu.",
      };
    }

    const dbPromo = await ctx.db
      .query("promoCodes")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first();

    if (dbPromo) {
      let userUses = 0;
      if (userId) {
        const redemptions = await ctx.db
          .query("promoRedemptions")
          .withIndex("by_promo_user", (q) =>
            q.eq("promoId", dbPromo._id).eq("userId", userId)
          )
          .collect();
        userUses = redemptions.length;
      }
      return evaluatePromo(dbPromo, userUses, originalAmount, planId, effectiveBill);
    }

    const seed = DEFAULT_PROMO_SEEDS.find((s) => s.code === code);
    if (!seed) {
      return {
        valid: false,
        code,
        discountAmount: 0,
        finalAmount: originalAmount,
        reason: "Kode promo tidak ditemukan.",
      };
    }
    return evaluatePromo(
      { ...seed, startDate: 0, currentUses: 0, isActive: true },
      0,
      originalAmount,
      planId,
      effectiveBill
    );
  },
});

export const getBillingOverview = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const now = Date.now();
    const [access, paymentsRaw, invoicesRaw, founderPromo] = await Promise.all([
      resolveEffectiveAccess(ctx, userId, now, now),
      ctx.db
        .query("payments")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("invoices")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("promoCodes")
        .withIndex("by_code", (q) => q.eq("code", "FOUNDER699"))
        .first(),
    ]);

    const sortedPayments = paymentsRaw.sort((a, b) => b.createdAt - a.createdAt);
    const activePendingPayment =
      sortedPayments.find(
        (p) => p.status === "pending" && (!p.expiresAt || p.expiresAt > now)
      ) || null;

    const paymentMap = new Map(sortedPayments.map((p) => [p._id, p]));
    const invoices = invoicesRaw
      .sort((a, b) => b.issuedAt - a.issuedAt)
      .map((inv) => {
        const pay = paymentMap.get(inv.paymentId);
        return {
          id: String(inv._id),
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName,
          customerEmail: inv.customerEmail,
          planId: pay?.planId || ("plus" as const),
          planName: pay?.planId === "pro" ? "Pro" : "Plus",
          bill: pay?.bill || ("month" as const),
          method: pay?.channel || pay?.method || "midtrans",
          originalAmount: pay?.originalAmount ?? inv.totalAmount,
          discountAmount: pay?.discountAmount ?? 0,
          amount: inv.totalAmount,
          promoCode: pay?.promoCode,
          status: (pay?.status || "paid") as "paid" | "pending" | "expired" | "failed",
          paidAt: pay?.paidAt ?? inv.issuedAt,
        };
      });

    const founderSlotsLeft = founderPromo
      ? founderPromo.isActive
        ? Math.max(0, founderPromo.maxUses - founderPromo.currentUses)
        : 0
      : 100;

    return {
      invoices,
      payments: sortedPayments.slice(0, 20).map((p) => ({
        id: String(p._id),
        invoiceNumber: p.invoiceNumber,
        planId: p.planId,
        bill: p.bill,
        amount: p.amount,
        originalAmount: p.originalAmount,
        discountAmount: p.discountAmount,
        promoCode: p.promoCode,
        method: p.method,
        channel: p.channel,
        status: p.status,
        vaNumber: p.vaNumber,
        bankCode: p.bankCode,
        billKey: p.billKey,
        billerCode: p.billerCode,
        qrUrl: p.qrUrl,
        qrString: p.qrString,
        deeplinkUrl: p.deeplinkUrl,
        expiresAt: p.expiresAt,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
      })),
      activePendingPayment: activePendingPayment
        ? {
            id: String(activePendingPayment._id),
            invoiceNumber: activePendingPayment.invoiceNumber,
            planId: activePendingPayment.planId,
            bill: activePendingPayment.bill,
            amount: activePendingPayment.amount,
            originalAmount: activePendingPayment.originalAmount,
            discountAmount: activePendingPayment.discountAmount,
            promoCode: activePendingPayment.promoCode,
            method: activePendingPayment.method,
            channel: activePendingPayment.channel,
            status: activePendingPayment.status,
            vaNumber: activePendingPayment.vaNumber,
            bankCode: activePendingPayment.bankCode,
            billKey: activePendingPayment.billKey,
            billerCode: activePendingPayment.billerCode,
            qrUrl: activePendingPayment.qrUrl,
            qrString: activePendingPayment.qrString,
            deeplinkUrl: activePendingPayment.deeplinkUrl,
            expiresAt: activePendingPayment.expiresAt,
            createdAt: activePendingPayment.createdAt,
          }
        : null,
      founderSlotsLeft,
      isLifetimeActive: access.isLifetimeActive,
      hasLiveGrant: access.hasLiveGrant,
      currentPlan: access.plan,
      currentBill: access.bill,
      currentPeriodEnd: access.currentPeriodEnd,
      gatewayConfigured: Boolean(readEnv("MIDTRANS_SERVER_KEY")),
      isProduction: getMidtransApiBase().isProduction,
    };
  },
});

export const preparePaymentContext = internalMutation({
  args: {
    planId: vPaidPlan,
    bill: vBillCycle,
    method: vPaymentMethod,
    promoCode: v.optional(v.string()),
  },
  handler: async (ctx, { planId, bill, method, promoCode }) => {
    const user = await requireUserDoc(ctx);
    const now = Date.now();

    // Ensure default promo rows exist in DB
    for (const seed of DEFAULT_PROMO_SEEDS) {
      const existingPromo = await ctx.db
        .query("promoCodes")
        .withIndex("by_code", (q) => q.eq("code", seed.code))
        .first();
      if (!existingPromo) {
        await ctx.db.insert("promoCodes", {
          ...seed,
          startDate: now - DAY_MS,
          currentUses: 0,
          isActive: true,
          createdAt: now,
        });
      }
    }

    const access = await resolveEffectiveAccess(ctx, user._id, user.createdAt, now);
    if (access.isLifetimeActive) {
      throw new ConvexError({
        code: "ALREADY_LIFETIME",
        message: "Akun Anda sudah memiliki akses Pro Lifetime aktif.",
      });
    }
    if (!access.isTrialActive && PLAN_RANK[access.plan] > PLAN_RANK[planId]) {
      throw new ConvexError({
        code: "CANNOT_DOWNGRADE_ACTIVE_PLAN",
        message:
          "Paket Pro Anda masih aktif. Tunggu hingga masa aktif Pro berakhir sebelum beralih ke paket Plus agar sisa hari Anda tidak hangus.",
      });
    }

    const { effectiveBill, originalAmount } = resolveCanonicalPrice(planId, bill);
    let discountAmount = 0;
    let finalAmount = originalAmount;
    let appliedPromoCode: string | undefined;

    const cleanCode = (promoCode || "").trim().toUpperCase();
    if (cleanCode) {
      const dbPromo = await ctx.db
        .query("promoCodes")
        .withIndex("by_code", (q) => q.eq("code", cleanCode))
        .first();
      if (!dbPromo) {
        throw new ConvexError({
          code: "INVALID_PROMO",
          message: "Kode promo tidak ditemukan.",
        });
      }
      const userRedemptions = await ctx.db
        .query("promoRedemptions")
        .withIndex("by_promo_user", (q) =>
          q.eq("promoId", dbPromo._id).eq("userId", user._id)
        )
        .collect();
      const promoCheck = evaluatePromo(
        dbPromo,
        userRedemptions.length,
        originalAmount,
        planId,
        effectiveBill,
        now
      );
      if (!promoCheck.valid) {
        throw new ConvexError({
          code: "INVALID_PROMO",
          message: promoCheck.reason || "Kode promo tidak valid.",
        });
      }
      discountAmount = promoCheck.discountAmount;
      finalAmount = promoCheck.finalAmount;
      appliedPromoCode = promoCheck.code;
    }

    // Reuse an identical live pending transaction if still active
    const existingPayments = await ctx.db
      .query("payments")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const reusable = existingPayments
      .sort((a, b) => b.createdAt - a.createdAt)
      .find(
        (p) =>
          p.status === "pending" &&
          p.planId === planId &&
          p.bill === effectiveBill &&
          p.method === method &&
          p.amount === finalAmount &&
          (p.promoCode || undefined) === appliedPromoCode &&
          (!p.expiresAt || p.expiresAt > now + 30_000)
      );

    if (reusable) {
      return {
        reused: true as const,
        invoiceNumber: reusable.invoiceNumber,
      };
    }

    await enforceRateLimit(ctx, {
      key: `checkout:${String(user._id)}`,
      maxRequests: 5,
      windowMs: 10 * 60_000,
      errorMessage:
        "Terlalu banyak permintaan pembayaran dalam 10 menit. Tunggu sebentar atau selesaikan tagihan yang ada.",
      now,
    });

    const invoiceNumber = generateInvoiceNumber(now);
    return {
      reused: false as const,
      userId: user._id,
      customerName: user.name || user.username || "Trader RTJ",
      customerEmail: user.email || "trader@roadtojournal.app",
      invoiceNumber,
      planId,
      effectiveBill,
      method,
      originalAmount,
      discountAmount,
      finalAmount,
      promoCode: appliedPromoCode,
    };
  },
});

export const recordPendingPayment = internalMutation({
  args: {
    userId: v.id("users"),
    invoiceNumber: v.string(),
    planId: vPaidPlan,
    bill: vBillCycle,
    amount: v.number(),
    originalAmount: v.number(),
    discountAmount: v.number(),
    promoCode: v.optional(v.string()),
    method: vPaymentMethod,
    channel: v.optional(v.string()),
    gatewayReference: v.optional(v.string()),
    vaNumber: v.optional(v.string()),
    bankCode: v.optional(v.string()),
    billKey: v.optional(v.string()),
    billerCode: v.optional(v.string()),
    qrUrl: v.optional(v.string()),
    qrString: v.optional(v.string()),
    deeplinkUrl: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
  },
  returns: v.id("payments"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("payments", {
      userId: args.userId,
      invoiceNumber: args.invoiceNumber,
      planId: args.planId,
      bill: args.bill,
      amount: args.amount,
      originalAmount: args.originalAmount,
      discountAmount: args.discountAmount,
      promoCode: args.promoCode,
      method: args.method,
      channel: args.channel,
      status: "pending",
      gateway: "midtrans",
      gatewayReference: args.gatewayReference,
      idempotencyKey: args.invoiceNumber,
      vaNumber: args.vaNumber,
      bankCode: args.bankCode,
      billKey: args.billKey,
      billerCode: args.billerCode,
      qrUrl: args.qrUrl,
      qrString: args.qrString,
      deeplinkUrl: args.deeplinkUrl,
      expiresAt: args.expiresAt,
      createdAt: Date.now(),
    });
  },
});

export const getOwnedPaymentByInvoice = internalQuery({
  args: { invoiceNumber: v.string() },
  handler: async (ctx, { invoiceNumber }) => {
    const userId = await requireUserId(ctx);
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_invoice", (q) => q.eq("invoiceNumber", invoiceNumber))
      .first();
    if (!payment || payment.userId !== userId) {
      throw new ConvexError({
        code: "PAYMENT_NOT_FOUND",
        message: "Transaksi pembayaran tidak ditemukan.",
      });
    }
    return payment;
  },
});

export const getPaymentByInvoiceForAdmin = internalQuery({
  args: { invoiceNumber: v.string() },
  handler: async (ctx, { invoiceNumber }) => {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_invoice", (q) => q.eq("invoiceNumber", invoiceNumber))
      .first();
    if (!payment) {
      throw new ConvexError({
        code: "PAYMENT_NOT_FOUND",
        message: "Transaksi pembayaran tidak ditemukan.",
      });
    }
    return payment;
  },
});

export const markPaymentExpired = internalMutation({
  args: { paymentId: v.id("payments") },
  returns: v.null(),
  handler: async (ctx, { paymentId }) => {
    const payment = await ctx.db.get(paymentId);
    if (!payment || payment.status === "paid") return null;
    await ctx.db.patch(paymentId, { status: "expired" });
    return null;
  },
});

export async function applyMidtransNotificationLogic(
  ctx: MutationCtx,
  args: {
    orderId: string;
    transactionStatus: string;
    fraudStatus?: string;
    rawGrossAmount: string;
    transactionId?: string;
    paymentType?: string;
  }
): Promise<{ status: string }> {
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_invoice", (q) => q.eq("invoiceNumber", args.orderId))
      .first();
    if (!payment) {
      return { status: "not_found" };
    }

    if (payment.status === "paid") {
      return { status: "already_paid" };
    }

    const parsedGross = Math.round(Number(args.rawGrossAmount));
    if (!Number.isFinite(parsedGross) || parsedGross !== payment.amount) {
      await ctx.db.patch(payment._id, {
        status: "failed",
        gatewayReference: args.transactionId || payment.gatewayReference,
      });
      return { status: "amount_mismatch" };
    }

    const now = Date.now();
    const isPaid =
      args.transactionStatus === "settlement" ||
      (args.transactionStatus === "capture" &&
        (!args.fraudStatus || args.fraudStatus === "accept"));

    if (isPaid) {
      await ctx.db.patch(payment._id, {
        status: "paid",
        paidAt: now,
        gatewayReference: args.transactionId || payment.gatewayReference,
        channel: args.paymentType || payment.channel,
      });

      const user = await ctx.db.get(payment.userId);
      const existingInv = await ctx.db
        .query("invoices")
        .withIndex("by_invoice", (q) => q.eq("invoiceNumber", payment.invoiceNumber))
        .first();

      if (!existingInv) {
        await ctx.db.insert("invoices", {
          paymentId: payment._id,
          userId: payment.userId,
          invoiceNumber: payment.invoiceNumber,
          customerName: user?.name || user?.username || "Trader RTJ",
          customerEmail: user?.email || "",
          itemsJson: JSON.stringify([
            {
              planId: payment.planId,
              bill: payment.bill,
              originalAmount: payment.originalAmount,
              discountAmount: payment.discountAmount,
              promoCode: payment.promoCode || null,
              amount: payment.amount,
            },
          ]),
          totalAmount: payment.amount,
          issuedAt: now,
        });
      }

      if (payment.promoCode) {
        const promo = await ctx.db
          .query("promoCodes")
          .withIndex("by_code", (q) => q.eq("code", payment.promoCode!))
          .first();
        if (promo) {
          const userRedemptions = await ctx.db
            .query("promoRedemptions")
            .withIndex("by_promo_user", (q) =>
              q.eq("promoId", promo._id).eq("userId", payment.userId)
            )
            .collect();
          const alreadyLogged = userRedemptions.some((r) => r.paymentId === payment._id);
          if (!alreadyLogged) {
            await ctx.db.insert("promoRedemptions", {
              promoId: promo._id,
              userId: payment.userId,
              paymentId: payment._id,
              discountAmount: payment.discountAmount,
              redeemedAt: now,
            });
            await ctx.db.patch(promo._id, {
              currentUses: promo.currentUses + 1,
            });
          }
        }
      }

      const existingSub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", payment.userId))
        .first();

      const cycleMs = payment.bill === "year" ? 365 * DAY_MS : 30 * DAY_MS;
      let nextPeriodEnd: number | undefined;
      if (payment.bill === "life") {
        nextPeriodEnd = undefined;
      } else if (
        existingSub &&
        existingSub.status === "active" &&
        existingSub.planId === payment.planId &&
        existingSub.currentPeriodEnd &&
        existingSub.currentPeriodEnd > now
      ) {
        // Renewal on same tier extends from existing expiry date
        nextPeriodEnd = existingSub.currentPeriodEnd + cycleMs;
      } else if (
        existingSub &&
        existingSub.status === "active" &&
        existingSub.planId === "plus" &&
        payment.planId === "pro" &&
        existingSub.currentPeriodEnd &&
        existingSub.currentPeriodEnd > now
      ) {
        // Proportional conversion of remaining Plus days into bonus Pro days
        const remainingPlusMs = existingSub.currentPeriodEnd - now;
        const convertedProBonusMs = Math.floor(
          remainingPlusMs * (24999 / 49999)
        );
        nextPeriodEnd = now + cycleMs + convertedProBonusMs;
      } else if (
        existingSub &&
        existingSub.status === "trial" &&
        payment.planId === "pro" &&
        existingSub.trialEndsAt > now
      ) {
        // Early upgrade to Pro during Reverse Trial preserves remaining trial days
        nextPeriodEnd = existingSub.trialEndsAt + cycleMs;
      } else {
        // New upgrade (or Plus during trial) starts fresh cycle immediately
        nextPeriodEnd = now + cycleMs;
      }

      if (existingSub) {
        await ctx.db.patch(existingSub._id, {
          planId: payment.planId,
          bill: payment.bill,
          status: "active",
          trialEndsAt: 0,
          currentPeriodEnd: nextPeriodEnd,
          expiryReminderSentFor: undefined,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("subscriptions", {
          userId: payment.userId,
          planId: payment.planId,
          bill: payment.bill,
          status: "active",
          since: now,
          trialEndsAt: 0,
          currentPeriodEnd: nextPeriodEnd,
          updatedAt: now,
        });
      }

      if (user?.email && ctx.scheduler) {
        const receipt = renderPaymentReceiptEmail({
          name: user.name || user.username || "Trader",
          invoiceNumber: payment.invoiceNumber,
          planId: payment.planId,
          bill: payment.bill,
          originalAmount: payment.originalAmount,
          discountAmount: payment.discountAmount,
          promoCode: payment.promoCode,
          amount: payment.amount,
          method: args.paymentType || payment.channel || payment.method,
          paidAt: now,
          periodEnd: nextPeriodEnd,
          appUrl: readEnv("SITE_URL"),
        });
        await ctx.scheduler.runAfter(0, internal.emailSender.sendTransactionalEmailSafe, {
          to: user.email,
          subject: receipt.subject,
          html: receipt.html,
          text: receipt.text,
        });
      }

      return { status: "paid" };
    }

    if (
      args.transactionStatus === "expire" ||
      args.transactionStatus === "cancel" ||
      args.transactionStatus === "deny"
    ) {
      const nextStatus = args.transactionStatus === "deny" ? "failed" : "expired";
      await ctx.db.patch(payment._id, {
        status: nextStatus,
        gatewayReference: args.transactionId || payment.gatewayReference,
      });
      return { status: nextStatus };
    }

    return { status: "pending" };
}

export const applyMidtransNotification = internalMutation({
  args: {
    orderId: v.string(),
    transactionStatus: v.string(),
    fraudStatus: v.optional(v.string()),
    rawGrossAmount: v.string(),
    transactionId: v.optional(v.string()),
    paymentType: v.optional(v.string()),
  },
  returns: v.object({
    status: v.string(),
  }),
  handler: async (ctx, args) => {
    return await applyMidtransNotificationLogic(ctx, args);
  },
});

interface MidtransChargeResponse {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  payment_type?: string;
  va_numbers?: { bank?: string; va_number?: string }[];
  permata_va_number?: string;
  bill_key?: string;
  biller_code?: string;
  payment_code?: string;
  qr_string?: string;
  expiry_time?: string;
  actions?: { name?: string; method?: string; url?: string }[];
}

function parseMidtransExpiry(raw: string | undefined, fallbackMinutes: number): number {
  if (raw) {
    // Midtrans returns "YYYY-MM-DD HH:mm:ss" in WIB (+07:00)
    const iso = raw.includes("T") ? raw : `${raw.replace(" ", "T")}+07:00`;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return ms;
  }
  return Date.now() + fallbackMinutes * 60_000;
}

export const createMidtransPayment = action({
  args: {
    planId: vPaidPlan,
    bill: vBillCycle,
    method: vPaymentMethod,
    promoCode: v.optional(v.string()),
  },
  returns: v.object({
    invoiceNumber: v.string(),
    reused: v.boolean(),
  }),
  handler: async (ctx, args): Promise<{ invoiceNumber: string; reused: boolean }> => {
    const serverKey = readEnv("MIDTRANS_SERVER_KEY");
    if (!serverKey) {
      throw new ConvexError({
        code: "GATEWAY_NOT_CONFIGURED",
        message: "Payment Gateway Midtrans belum dikonfigurasi pada server Convex.",
      });
    }

    const prep = await ctx.runMutation(internal.billing.preparePaymentContext, args);
    if (prep.reused) {
      return { invoiceNumber: prep.invoiceNumber, reused: true };
    }

    const { baseUrl } = getMidtransApiBase();
    const expiryMinutes = args.method === "qris" || args.method === "gopay" ? 15 : 1440;
    const planLabel = prep.planId === "pro" ? "Pro" : "Plus";
    const cycleLabel =
      prep.effectiveBill === "life"
        ? "Lifetime"
        : prep.effectiveBill === "year"
          ? "Tahunan"
          : "Bulanan";

    const chargePayload: Record<string, unknown> = {
      transaction_details: {
        order_id: prep.invoiceNumber,
        gross_amount: prep.finalAmount,
      },
      customer_details: {
        first_name: prep.customerName.slice(0, 50),
        email: prep.customerEmail,
      },
      item_details: [
        {
          id: `rtj_${prep.planId}_${prep.effectiveBill}`,
          price: prep.finalAmount,
          quantity: 1,
          name: `Road To Journal ${planLabel} (${cycleLabel})`.slice(0, 50),
        },
      ],
      custom_expiry: {
        expiry_duration: expiryMinutes,
        unit: "minute",
      },
    };

    if (args.method === "qris") {
      chargePayload.payment_type = "qris";
      chargePayload.qris = { acquirer: "gopay" };
    } else if (args.method === "gopay") {
      chargePayload.payment_type = "gopay";
    } else if (args.method === "va_mandiri") {
      chargePayload.payment_type = "echannel";
      chargePayload.echannel = {
        bill_info1: "Langganan:",
        bill_info2: `RTJ ${planLabel}`,
      };
    } else {
      const bankMap: Record<string, string> = {
        va_bca: "bca",
        va_bni: "bni",
        va_bri: "bri",
        va_permata: "permata",
      };
      chargePayload.payment_type = "bank_transfer";
      chargePayload.bank_transfer = { bank: bankMap[args.method] || "bca" };
    }

    const authHeader = `Basic ${btoa(`${serverKey}:`)}`;
    const response = await fetch(`${baseUrl}/v2/charge`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(chargePayload),
    });

    const body = (await response.json().catch(() => ({}))) as MidtransChargeResponse;
    const statusNum = Number(body.status_code || response.status);
    if (!response.ok || (statusNum !== 200 && statusNum !== 201)) {
      throw new ConvexError({
        code: "MIDTRANS_CHARGE_FAILED",
        message:
          body.status_message ||
          "Midtrans menolak pembuatan transaksi. Periksa konfigurasi channel pembayaran di Dashboard Midtrans.",
      });
    }

    const vaEntry = body.va_numbers?.[0];
    const vaNumber = vaEntry?.va_number || body.permata_va_number;
    const bankCode = vaEntry?.bank || (body.permata_va_number ? "permata" : undefined);
    const qrAction = body.actions?.find(
      (a) => a.name === "generate-qr-code" || a.name === "generate-qr-code-v2"
    );
    const deeplinkAction = body.actions?.find((a) => a.name === "deeplink-redirect");
    const expiresAt = parseMidtransExpiry(body.expiry_time, expiryMinutes);

    await ctx.runMutation(internal.billing.recordPendingPayment, {
      userId: prep.userId,
      invoiceNumber: prep.invoiceNumber,
      planId: prep.planId,
      bill: prep.effectiveBill,
      amount: prep.finalAmount,
      originalAmount: prep.originalAmount,
      discountAmount: prep.discountAmount,
      promoCode: prep.promoCode,
      method: args.method,
      channel: body.payment_type || args.method,
      gatewayReference: body.transaction_id,
      vaNumber,
      bankCode,
      billKey: body.bill_key,
      billerCode: body.biller_code || body.payment_code,
      qrUrl: qrAction?.url,
      qrString: body.qr_string,
      deeplinkUrl: deeplinkAction?.url,
      expiresAt,
    });

    return { invoiceNumber: prep.invoiceNumber, reused: false };
  },
});

export const cancelPendingMidtransPayment = action({
  args: { invoiceNumber: v.string() },
  returns: v.null(),
  handler: async (ctx, { invoiceNumber }) => {
    const payment = await ctx.runQuery(internal.billing.getOwnedPaymentByInvoice, {
      invoiceNumber,
    });
    if (payment.status !== "pending") return null;

    const serverKey = readEnv("MIDTRANS_SERVER_KEY");
    if (serverKey) {
      const { baseUrl } = getMidtransApiBase();
      const authHeader = `Basic ${btoa(`${serverKey}:`)}`;
      await fetch(`${baseUrl}/v2/${encodeURIComponent(invoiceNumber)}/cancel`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          Accept: "application/json",
        },
      }).catch(() => {
        // Ignore network/already-canceled responses from Midtrans
      });
    }

    await ctx.runMutation(internal.billing.markPaymentExpired, {
      paymentId: payment._id,
    });
    return null;
  },
});

export const syncMidtransTransactionStatus = action({
  args: { invoiceNumber: v.string() },
  returns: v.object({ status: v.string() }),
  handler: async (ctx, { invoiceNumber }): Promise<{ status: string }> => {
    const payment = await ctx.runQuery(internal.billing.getOwnedPaymentByInvoice, {
      invoiceNumber,
    });
    if (payment.status === "paid") {
      return { status: "paid" };
    }

    const serverKey = readEnv("MIDTRANS_SERVER_KEY");
    if (!serverKey) {
      throw new ConvexError({
        code: "GATEWAY_NOT_CONFIGURED",
        message: "Payment Gateway Midtrans belum dikonfigurasi.",
      });
    }

    const { baseUrl } = getMidtransApiBase();
    const authHeader = `Basic ${btoa(`${serverKey}:`)}`;
    const res = await fetch(`${baseUrl}/v2/${encodeURIComponent(invoiceNumber)}/status`, {
      method: "GET",
      headers: {
        Authorization: authHeader,
        Accept: "application/json",
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      transaction_status?: string;
      fraud_status?: string;
      gross_amount?: string;
      transaction_id?: string;
      payment_type?: string;
    };

    if (!res.ok || !data.transaction_status || !data.gross_amount) {
      return { status: payment.status };
    }

    return await ctx.runMutation(internal.billing.applyMidtransNotification, {
      orderId: invoiceNumber,
      transactionStatus: data.transaction_status,
      fraudStatus: data.fraud_status,
      rawGrossAmount: String(data.gross_amount),
      transactionId: data.transaction_id,
      paymentType: data.payment_type,
    });
  },
});

export async function expireStalePendingPaymentsLogic(
  ctx: Pick<MutationCtx, "db">,
  now = Date.now()
): Promise<{ expiredCount: number }> {
  const pending = await ctx.db
    .query("payments")
    .withIndex("by_status", (q) => q.eq("status", "pending"))
    .collect();

  let expiredCount = 0;
  for (const p of pending) {
    const cutoff = p.expiresAt ?? p.createdAt + DAY_MS;
    if (cutoff <= now) {
      await ctx.db.patch(p._id, { status: "expired" });
      expiredCount += 1;
    }
  }
  return { expiredCount };
}

export const expireStalePendingPayments = internalMutation({
  args: {},
  returns: v.object({ expiredCount: v.number() }),
  handler: async (ctx) => {
    return await expireStalePendingPaymentsLogic(ctx);
  },
});

export async function cleanupExpiredOtpsLogic(
  ctx: Pick<MutationCtx, "db">,
  now = Date.now()
): Promise<{ deletedCount: number }> {
  const staleCutoff = now - DAY_MS;
  const staleOtps = await ctx.db
    .query("emailOtps")
    .withIndex("by_expires", (q) => q.lt("expiresAt", staleCutoff))
    .take(200);

  let deletedCount = 0;
  for (const otp of staleOtps) {
    await ctx.db.delete(otp._id);
    deletedCount += 1;
  }

  // Also purge stale rate-limit windows older than 24 hours
  const allLimits = await ctx.db.query("rateLimits").take(200);
  for (const row of allLimits) {
    if (row.windowStart < staleCutoff) {
      await ctx.db.delete(row._id);
    }
  }

  return { deletedCount };
}

export const cleanupExpiredOtps = internalMutation({
  args: {},
  returns: v.object({ deletedCount: v.number() }),
  handler: async (ctx) => {
    return await cleanupExpiredOtpsLogic(ctx);
  },
});

export async function processSubscriptionLifecycleLogic(
  ctx: Pick<MutationCtx, "db"> & Partial<Pick<MutationCtx, "scheduler">>,
  now = Date.now()
): Promise<{ expiredCount: number; remindersSent: number }> {
  const activeSubs = await ctx.db
    .query("subscriptions")
    .withIndex("by_status", (q) => q.eq("status", "active"))
    .collect();

  const threeDaysMs = 3 * DAY_MS;
  const appUrl = readEnv("SITE_URL");
  let expiredCount = 0;
  let remindersSent = 0;

  for (const sub of activeSubs) {
    if (sub.planId === "free" || sub.bill === "life" || !sub.currentPeriodEnd) {
      continue;
    }

    if (sub.currentPeriodEnd <= now) {
      await ctx.db.patch(sub._id, {
        status: "expired",
        updatedAt: now,
      });
      expiredCount += 1;
      continue;
    }

    const remainingMs = sub.currentPeriodEnd - now;
    if (remainingMs <= threeDaysMs && sub.expiryReminderSentFor !== sub.currentPeriodEnd) {
      const user = await ctx.db.get(sub.userId);
      if (!user || !user.email || user.role === "SUPER_ADMIN") continue;

      const grants = await ctx.db
        .query("freeAccessGrants")
        .withIndex("by_user", (q) => q.eq("userId", sub.userId))
        .collect();
      const hasPermanentGrant = grants.some(
        (g) => g.status === "active" && g.expirationDate === undefined
      );
      if (hasPermanentGrant) continue;

      await ctx.db.patch(sub._id, {
        expiryReminderSentFor: sub.currentPeriodEnd,
        updatedAt: now,
      });

      const daysLeft = Math.max(1, Math.ceil(remainingMs / DAY_MS));
      const emailPayload = renderExpiryReminderEmail({
        name: user.name || user.username || "Trader",
        planId: sub.planId,
        bill: sub.bill,
        periodEnd: sub.currentPeriodEnd,
        daysLeft,
        appUrl,
      });

      if (ctx.scheduler) {
        await ctx.scheduler.runAfter(0, internal.emailSender.sendTransactionalEmailSafe, {
          to: user.email,
          subject: emailPayload.subject,
          html: emailPayload.html,
          text: emailPayload.text,
        });
      }
      remindersSent += 1;
    }
  }

  const trialSubs = await ctx.db
    .query("subscriptions")
    .withIndex("by_status", (q) => q.eq("status", "trial"))
    .collect();

  for (const sub of trialSubs) {
    if (sub.trialEndsAt <= now) {
      await ctx.db.patch(sub._id, {
        status: "active",
        planId: "free",
        trialEndsAt: 0,
        updatedAt: now,
      });
      expiredCount += 1;
      continue;
    }

    const remainingMs = sub.trialEndsAt - now;
    if (remainingMs <= threeDaysMs && sub.expiryReminderSentFor !== sub.trialEndsAt) {
      const user = await ctx.db.get(sub.userId);
      if (!user || !user.email || user.role === "SUPER_ADMIN") continue;

      const grants = await ctx.db
        .query("freeAccessGrants")
        .withIndex("by_user", (q) => q.eq("userId", sub.userId))
        .collect();
      const hasLiveGrant = grants.some(
        (g) => g.status === "active" && (g.expirationDate === undefined || g.expirationDate > now)
      );
      if (hasLiveGrant) continue;

      await ctx.db.patch(sub._id, {
        expiryReminderSentFor: sub.trialEndsAt,
        updatedAt: now,
      });

      const daysLeft = Math.max(1, Math.ceil(remainingMs / DAY_MS));
      const emailPayload = renderExpiryReminderEmail({
        name: user.name || user.username || "Trader",
        planId: "pro",
        bill: "month",
        periodEnd: sub.trialEndsAt,
        daysLeft,
        appUrl,
        isTrial: true,
      });

      if (ctx.scheduler) {
        await ctx.scheduler.runAfter(0, internal.emailSender.sendTransactionalEmailSafe, {
          to: user.email,
          subject: emailPayload.subject,
          html: emailPayload.html,
          text: emailPayload.text,
        });
      }
      remindersSent += 1;
    }
  }

  return { expiredCount, remindersSent };
}

export const processSubscriptionLifecycle = internalMutation({
  args: {},
  returns: v.object({
    expiredCount: v.number(),
    remindersSent: v.number(),
  }),
  handler: async (ctx) => {
    return await processSubscriptionLifecycleLogic(ctx);
  },
});
