import { ConvexError, v } from "convex/values";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import {
  requireSuperAdmin,
  writeAdminAuditLog,
} from "./lib/authGuard";
import { resolveEffectiveAccess } from "./lib/planGuard";
import { applyMidtransNotificationLogic } from "./billing";

const DAY_MS = 24 * 60 * 60 * 1000;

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

function toBase64Ascii(input: string): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  let i = 0;
  while (i < input.length) {
    const c1 = input.charCodeAt(i++);
    const c2 = i < input.length ? input.charCodeAt(i++) : Number.NaN;
    const c3 = i < input.length ? input.charCodeAt(i++) : Number.NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (Number.isNaN(c2) ? 0 : c2 >> 4);
    const e3 = Number.isNaN(c2)
      ? 64
      : ((c2 & 15) << 2) | (Number.isNaN(c3) ? 0 : c3 >> 6);
    const e4 = Number.isNaN(c3) ? 64 : c3 & 63;
    output +=
      chars.charAt(e1) +
      chars.charAt(e2) +
      (e3 === 64 ? "=" : chars.charAt(e3)) +
      (e4 === 64 ? "=" : chars.charAt(e4));
  }
  return output;
}

// ============================================================================
// INTERNAL HELPERS FOR ADMIN ACTIONS
// ============================================================================

export const verifySuperAdminInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const admin = await requireSuperAdmin(ctx);
    return {
      adminId: admin._id,
      adminEmail: admin.email || admin.username || String(admin._id),
    };
  },
});

export const recordAdminAuditInternal = internalMutation({
  args: {
    adminId: v.id("users"),
    adminEmail: v.string(),
    action: v.string(),
    targetType: v.string(),
    targetId: v.optional(v.string()),
    summary: v.string(),
    metadataJson: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("adminAuditLogs", {
      adminId: args.adminId,
      adminEmail: args.adminEmail,
      action: args.action,
      targetType: args.targetType,
      targetId: args.targetId,
      summary: args.summary.slice(0, 400),
      metadataJson: args.metadataJson?.slice(0, 2000),
      createdAt: Date.now(),
    });
    return null;
  },
});

// ============================================================================
// 1. OVERVIEW METRICS
// ============================================================================

export const getOverviewMetrics = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);

    const now = Date.now();
    const sevenDaysAgo = now - 7 * DAY_MS;
    const monthStart = new Date(now);
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();

    const [users, payments, promos, threads, files, sysSettings, announcements] =
      await Promise.all([
        ctx.db.query("users").collect(),
        ctx.db.query("payments").collect(),
        ctx.db.query("promoCodes").collect(),
        ctx.db.query("supportThreads").collect(),
        ctx.db.query("userFiles").collect(),
        ctx.db
          .query("systemSettings")
          .withIndex("by_key", (q) => q.eq("key", "global"))
          .first(),
        ctx.db
          .query("systemAnnouncements")
          .withIndex("by_active", (q) => q.eq("isActive", true))
          .collect(),
      ]);

    const accessList = await Promise.all(
      users.map((u) => resolveEffectiveAccess(ctx, u._id, u.createdAt, now))
    );

    let freeCount = 0;
    let plusCount = 0;
    let proCount = 0;
    let active7dCount = 0;
    let suspendedCount = 0;
    let adminCount = 0;

    users.forEach((u, idx) => {
      const plan = accessList[idx].plan;
      if (plan === "pro") proCount += 1;
      else if (plan === "plus") plusCount += 1;
      else freeCount += 1;

      if ((u.lastSignInAt || u.updatedAt || u.createdAt) >= sevenDaysAgo) {
        active7dCount += 1;
      }
      if (u.isSuspended) suspendedCount += 1;
      if (u.role === "SUPER_ADMIN") adminCount += 1;
    });

    let totalRevenueIdr = 0;
    let monthRevenueIdr = 0;
    let paidPayments = 0;
    let pendingPayments = 0;
    let failedPayments = 0;
    let expiredPayments = 0;

    for (const p of payments) {
      if (p.status === "paid") {
        paidPayments += 1;
        totalRevenueIdr += p.amount;
        if ((p.paidAt || p.createdAt) >= monthStartMs) {
          monthRevenueIdr += p.amount;
        }
      } else if (p.status === "pending") {
        pendingPayments += 1;
      } else if (p.status === "failed") {
        failedPayments += 1;
      } else {
        expiredPayments += 1;
      }
    }

    const founderPromo = promos.find((p) => p.code === "FOUNDER699");
    const founderSlotsLeft = founderPromo
      ? Math.max(0, founderPromo.maxUses - founderPromo.currentUses)
      : 100;

    let openSupportThreads = 0;
    let unreadSupportMessages = 0;
    for (const t of threads) {
      if (t.status === "open") openSupportThreads += 1;
      unreadSupportMessages += t.unreadByAdmin || 0;
    }

    const { isProduction } = getMidtransApiBase();

    return {
      totalUsers: users.length,
      active7dCount,
      suspendedCount,
      adminCount,
      planBreakdown: {
        free: freeCount,
        plus: plusCount,
        pro: proCount,
      },
      totalRevenueIdr,
      monthRevenueIdr,
      payments: {
        total: payments.length,
        paid: paidPayments,
        pending: pendingPayments,
        failed: failedPayments,
        expired: expiredPayments,
      },
      founderSlotsLeft,
      activePromoCount: promos.filter((p) => p.isActive).length,
      support: {
        openThreads: openSupportThreads,
        unreadMessages: unreadSupportMessages,
        totalThreads: threads.length,
      },
      storageFileCount: files.length,
      activeAnnouncementCount: announcements.length,
      maintenanceMode: Boolean(sysSettings?.maintenanceMode),
      supportOnline: sysSettings?.supportOnline ?? true,
      gatewayConfigured: Boolean(readEnv("MIDTRANS_SERVER_KEY")),
      isMidtransProduction: isProduction,
    };
  },
});

// ============================================================================
// 2. USERS, ROLES & SUSPENSION
// ============================================================================

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);

    const now = Date.now();
    const [users, accounts] = await Promise.all([
      ctx.db.query("users").collect(),
      ctx.db.query("tradingAccounts").collect(),
    ]);

    const accByUser = new Map<string, number>();
    for (const a of accounts) {
      const k = String(a.userId);
      accByUser.set(k, (accByUser.get(k) || 0) + 1);
    }

    const enriched = await Promise.all(
      users.map(async (u) => {
        const access = await resolveEffectiveAccess(ctx, u._id, u.createdAt, now);
        const avatarStorageUrl = u.avatarStorageId
          ? await ctx.storage.getUrl(u.avatarStorageId)
          : null;
        return {
          id: u._id,
          name: u.name || u.username || "Trader",
          username: u.username || "",
          email: u.email || "",
          emailVerified: Boolean(u.emailVerified),
          role: u.role,
          isSuspended: Boolean(u.isSuspended),
          suspendReason: u.suspendReason || "",
          avatarUrl: avatarStorageUrl || u.image || "",
          provider: u.hasPassword ? ("email" as const) : ("google" as const),
          plan: access.plan,
          bill: access.bill,
          isLifetimeActive: access.isLifetimeActive,
          hasLiveGrant: access.hasLiveGrant,
          accountCount: accByUser.get(String(u._id)) || 0,
          tradeCount: u.tradeCount ?? 0,
          fileCount: u.fileCount ?? 0,
          lastSignInAt: u.lastSignInAt || null,
          createdAt: u.createdAt,
        };
      })
    );

    return enriched.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const setUserRole = mutation({
  args: {
    targetUserId: v.id("users"),
    role: v.union(v.literal("USER"), v.literal("SUPER_ADMIN")),
  },
  returns: v.null(),
  handler: async (ctx, { targetUserId, role }) => {
    const admin = await requireSuperAdmin(ctx);
    const target = await ctx.db.get(targetUserId);
    if (!target) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "User tidak ditemukan." });
    }

    if (target._id === admin._id && role !== "SUPER_ADMIN") {
      const allUsers = await ctx.db.query("users").collect();
      const otherAdmins = allUsers.filter(
        (u) => u._id !== admin._id && u.role === "SUPER_ADMIN" && !u.isSuspended
      );
      if (otherAdmins.length === 0) {
        throw new ConvexError({
          code: "LAST_ADMIN",
          message: "Tidak dapat menurunkan role Super Admin terakhir.",
        });
      }
    }

    await ctx.db.patch(targetUserId, {
      role,
      updatedAt: Date.now(),
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "USER_ROLE_CHANGED",
      targetType: "user",
      targetId: String(targetUserId),
      summary: `Ubah role ${target.email || target.username} menjadi ${role}`,
      metadata: { previousRole: target.role, nextRole: role },
    });

    return null;
  },
});

export const setUserSuspended = mutation({
  args: {
    targetUserId: v.id("users"),
    suspended: v.boolean(),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { targetUserId, suspended, reason }) => {
    const admin = await requireSuperAdmin(ctx);
    const target = await ctx.db.get(targetUserId);
    if (!target) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "User tidak ditemukan." });
    }
    if (target._id === admin._id) {
      throw new ConvexError({
        code: "INVALID_ACTION",
        message: "Tidak dapat menangguhkan akun Anda sendiri.",
      });
    }
    if (target.role === "SUPER_ADMIN" && suspended) {
      throw new ConvexError({
        code: "INVALID_ACTION",
        message: "Turunkan role Super Admin terlebih dahulu sebelum menangguhkan akun.",
      });
    }

    const cleanReason = (reason || "").trim().slice(0, 240);
    await ctx.db.patch(targetUserId, {
      isSuspended: suspended,
      suspendReason: suspended ? cleanReason || "Pelanggaran ketentuan layanan." : undefined,
      updatedAt: Date.now(),
    });

    await writeAdminAuditLog(ctx, admin, {
      action: suspended ? "USER_SUSPENDED" : "USER_UNSUSPENDED",
      targetType: "user",
      targetId: String(targetUserId),
      summary: suspended
        ? `Tangguhkan akun ${target.email || target.username}: ${cleanReason || "Tanpa catatan"}`
        : `Aktifkan kembali akun ${target.email || target.username}`,
    });

    return null;
  },
});

export const adminMarkEmailVerified = mutation({
  args: {
    targetUserId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { targetUserId }) => {
    const admin = await requireSuperAdmin(ctx);
    const target = await ctx.db.get(targetUserId);
    if (!target) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "User tidak ditemukan." });
    }
    await ctx.db.patch(targetUserId, {
      emailVerified: true,
      requireEmailVerification: false,
      updatedAt: Date.now(),
    });
    await writeAdminAuditLog(ctx, admin, {
      action: "USER_EMAIL_VERIFIED_MANUAL",
      targetType: "user",
      targetId: String(targetUserId),
      summary: `Verifikasi manual email ${target.email || target.username}`,
    });
    return null;
  },
});

// ============================================================================
// 3. TRANSACTIONS, MIDTRANS SYNC & EMERGENCY MANUAL ACTIVATION
// ============================================================================

export const listPayments = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);

    const [payments, users] = await Promise.all([
      ctx.db.query("payments").collect(),
      ctx.db.query("users").collect(),
    ]);
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    return [...payments]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 250)
      .map((p) => {
        const u = userMap.get(String(p.userId));
        return {
          id: p._id,
          userId: p.userId,
          userName: u?.name || u?.username || "Trader",
          userEmail: u?.email || "",
          invoiceNumber: p.invoiceNumber,
          planId: p.planId,
          bill: p.bill,
          amount: p.amount,
          originalAmount: p.originalAmount,
          discountAmount: p.discountAmount,
          promoCode: p.promoCode || "",
          method: p.method,
          channel: p.channel || "",
          status: p.status,
          vaNumber: p.vaNumber || "",
          billKey: p.billKey || "",
          gatewayReference: p.gatewayReference || "",
          expiresAt: p.expiresAt || null,
          paidAt: p.paidAt || null,
          createdAt: p.createdAt,
        };
      });
  },
});

export const adminSyncPaymentStatus = action({
  args: {
    invoiceNumber: v.string(),
  },
  returns: v.object({
    status: v.string(),
    midtransStatus: v.string(),
  }),
  handler: async (
    ctx,
    { invoiceNumber }
  ): Promise<{ status: string; midtransStatus: string }> => {
    const adminInfo = (await ctx.runQuery(
      internal.admin.verifySuperAdminInternal,
      {}
    )) as { adminId: import("./_generated/dataModel").Id<"users">; adminEmail: string };
    const serverKey = readEnv("MIDTRANS_SERVER_KEY");
    if (!serverKey) {
      throw new ConvexError({
        code: "MIDTRANS_NOT_CONFIGURED",
        message: "MIDTRANS_SERVER_KEY belum dipasang di Environment Variables Convex.",
      });
    }

    const payment = (await ctx.runQuery(
      internal.billing.getPaymentByInvoiceForAdmin,
      {
        invoiceNumber,
      }
    )) as import("./_generated/dataModel").Doc<"payments">;

    if (payment.status === "paid") {
      return { status: "paid", midtransStatus: "settlement" };
    }

    const { baseUrl } = getMidtransApiBase();
    const authHeader = `Basic ${toBase64Ascii(`${serverKey}:`)}`;

    const res = await fetch(
      `${baseUrl}/v2/${encodeURIComponent(payment.invoiceNumber)}/status`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: authHeader,
        },
      }
    );

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new ConvexError({
        code: "MIDTRANS_STATUS_ERROR",
        message:
          typeof data.status_message === "string"
            ? data.status_message
            : "Gagal memeriksa status transaksi di Midtrans.",
      });
    }

    const txStatus = String(data.transaction_status || "pending");
    const fraudStatus =
      typeof data.fraud_status === "string" ? data.fraud_status : undefined;
    const rawGross = String(data.gross_amount || `${payment.amount}.00`);
    const txId =
      typeof data.transaction_id === "string" ? data.transaction_id : undefined;
    const paymentType =
      typeof data.payment_type === "string" ? data.payment_type : undefined;

    const applied = (await ctx.runMutation(
      internal.billing.applyMidtransNotification,
      {
        orderId: payment.invoiceNumber,
        transactionStatus: txStatus,
        fraudStatus,
        rawGrossAmount: rawGross,
        transactionId: txId,
        paymentType,
      }
    )) as { status: string };

    await ctx.runMutation(internal.admin.recordAdminAuditInternal, {
      adminId: adminInfo.adminId,
      adminEmail: adminInfo.adminEmail,
      action: "PAYMENT_ADMIN_SYNCED",
      targetType: "payment",
      targetId: payment.invoiceNumber,
      summary: `Sinkronisasi status Midtrans untuk ${payment.invoiceNumber}: ${txStatus} -> ${applied.status}`,
    });

    return {
      status: applied.status,
      midtransStatus: txStatus,
    };
  },
});

export const adminMarkPaymentPaid = mutation({
  args: {
    invoiceNumber: v.string(),
    reason: v.string(),
  },
  returns: v.object({ status: v.string() }),
  handler: async (ctx, { invoiceNumber, reason }) => {
    const admin = await requireSuperAdmin(ctx);
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      throw new ConvexError({
        code: "REASON_REQUIRED",
        message: "Wajib mengisi alasan aktivasi manual minimal 5 karakter.",
      });
    }

    const payment = await ctx.db
      .query("payments")
      .withIndex("by_invoice", (q) => q.eq("invoiceNumber", invoiceNumber))
      .first();

    if (!payment) {
      throw new ConvexError({
        code: "PAYMENT_NOT_FOUND",
        message: "Transaksi tidak ditemukan.",
      });
    }

    const res = await applyMidtransNotificationLogic(ctx, {
      orderId: payment.invoiceNumber,
      transactionStatus: "settlement",
      fraudStatus: "accept",
      rawGrossAmount: `${payment.amount}.00`,
      transactionId: `MANUAL-${Date.now()}`,
      paymentType: payment.channel || payment.method,
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "PAYMENT_MANUAL_OVERRIDE_PAID",
      targetType: "payment",
      targetId: payment.invoiceNumber,
      summary: `Aktivasi manual darurat ${payment.invoiceNumber} (Rp${payment.amount.toLocaleString("id-ID")}): ${cleanReason}`,
      metadata: {
        userId: String(payment.userId),
        planId: payment.planId,
        bill: payment.bill,
        resultStatus: res.status,
      },
    });

    return res;
  },
});

// ============================================================================
// 4. FREE ACCESS GRANTS
// ============================================================================

export const listFreeGrants = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const now = Date.now();
    const [grants, users] = await Promise.all([
      ctx.db.query("freeAccessGrants").collect(),
      ctx.db.query("users").collect(),
    ]);
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    return [...grants]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((g) => {
        const u = userMap.get(String(g.userId));
        const granter = g.grantedBy ? userMap.get(String(g.grantedBy)) : null;
        const effectiveStatus =
          g.status === "active" && g.expirationDate && g.expirationDate <= now
            ? "expired"
            : g.status;
        return {
          id: g._id,
          userId: g.userId,
          userName: u?.name || u?.username || "Trader",
          userEmail: u?.email || "",
          planId: g.planId,
          durationType: g.durationType,
          durationDays: g.durationDays ?? null,
          startDate: g.startDate,
          expirationDate: g.expirationDate ?? null,
          reason: g.reason,
          status: effectiveStatus,
          grantedByEmail: granter?.email || "System",
          createdAt: g.createdAt,
        };
      });
  },
});

export const grantFreeAccess = mutation({
  args: {
    targetUserId: v.id("users"),
    planId: v.union(v.literal("plus"), v.literal("pro")),
    durationType: v.union(
      v.literal("7d"),
      v.literal("14d"),
      v.literal("30d"),
      v.literal("90d"),
      v.literal("lifetime")
    ),
    reason: v.string(),
  },
  returns: v.id("freeAccessGrants"),
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const target = await ctx.db.get(args.targetUserId);
    if (!target) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "User tidak ditemukan." });
    }

    const cleanReason = args.reason.trim().slice(0, 240);
    if (cleanReason.length < 3) {
      throw new ConvexError({
        code: "REASON_REQUIRED",
        message: "Alasan pemberian akses gratis minimal 3 karakter.",
      });
    }

    const now = Date.now();
    const dayMap: Record<string, number> = {
      "7d": 7,
      "14d": 14,
      "30d": 30,
      "90d": 90,
    };
    const durationDays = dayMap[args.durationType];
    const expirationDate = durationDays ? now + durationDays * DAY_MS : undefined;

    const grantId = await ctx.db.insert("freeAccessGrants", {
      userId: args.targetUserId,
      planId: args.planId,
      durationType: args.durationType,
      durationDays,
      startDate: now,
      expirationDate,
      reason: cleanReason,
      status: "active",
      grantedBy: admin._id,
      createdAt: now,
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "FREE_GRANT_CREATED",
      targetType: "freeAccessGrant",
      targetId: String(grantId),
      summary: `Beri akses gratis ${args.planId.toUpperCase()} (${args.durationType}) ke ${target.email || target.username}: ${cleanReason}`,
    });

    return grantId;
  },
});

export const revokeFreeGrant = mutation({
  args: {
    grantId: v.id("freeAccessGrants"),
  },
  returns: v.null(),
  handler: async (ctx, { grantId }) => {
    const admin = await requireSuperAdmin(ctx);
    const grant = await ctx.db.get(grantId);
    if (!grant) {
      throw new ConvexError({ code: "GRANT_NOT_FOUND", message: "Grant tidak ditemukan." });
    }
    const target = await ctx.db.get(grant.userId);
    await ctx.db.patch(grantId, { status: "revoked" });

    await writeAdminAuditLog(ctx, admin, {
      action: "FREE_GRANT_REVOKED",
      targetType: "freeAccessGrant",
      targetId: String(grantId),
      summary: `Cabut akses gratis ${grant.planId.toUpperCase()} milik ${target?.email || target?.username || String(grant.userId)}`,
    });

    return null;
  },
});

// ============================================================================
// 5. PROMO CODES CRUD
// ============================================================================

export const listPromoCodes = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const promos = await ctx.db.query("promoCodes").collect();
    return [...promos]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((p) => ({
        id: p._id,
        code: p.code,
        discountType: p.discountType,
        discountValue: p.discountValue,
        applicablePlans: p.applicablePlans,
        applicableCycles: p.applicableCycles,
        startDate: p.startDate,
        endDate: p.endDate ?? null,
        maxUses: p.maxUses,
        currentUses: p.currentUses,
        maxUsesPerUser: p.maxUsesPerUser,
        minTransactionAmount: p.minTransactionAmount,
        isActive: p.isActive,
        createdAt: p.createdAt,
      }));
  },
});

export const upsertPromoCode = mutation({
  args: {
    promoId: v.optional(v.id("promoCodes")),
    code: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    applicablePlans: v.array(v.string()),
    applicableCycles: v.array(v.string()),
    maxUses: v.number(),
    maxUsesPerUser: v.number(),
    minTransactionAmount: v.number(),
    endDate: v.optional(v.number()),
    isActive: v.boolean(),
  },
  returns: v.id("promoCodes"),
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const cleanCode = args.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (cleanCode.length < 3 || cleanCode.length > 32) {
      throw new ConvexError({
        code: "INVALID_CODE",
        message: "Kode promo harus 3-32 karakter alfanumerik.",
      });
    }
    if (args.discountValue <= 0) {
      throw new ConvexError({
        code: "INVALID_VALUE",
        message: "Nilai diskon harus lebih besar dari 0.",
      });
    }
    if (args.discountType === "percentage" && args.discountValue > 95) {
      throw new ConvexError({
        code: "INVALID_VALUE",
        message: "Diskon persentase maksimal 95%.",
      });
    }

    const plans = args.applicablePlans.length ? args.applicablePlans : ["plus", "pro"];
    const cycles = args.applicableCycles.length
      ? args.applicableCycles
      : ["month", "year", "life"];
    const now = Date.now();

    if (args.promoId) {
      const existing = await ctx.db.get(args.promoId);
      if (!existing) {
        throw new ConvexError({ code: "PROMO_NOT_FOUND", message: "Kode promo tidak ditemukan." });
      }
      if (existing.code !== cleanCode) {
        const clash = await ctx.db
          .query("promoCodes")
          .withIndex("by_code", (q) => q.eq("code", cleanCode))
          .first();
        if (clash) {
          throw new ConvexError({
            code: "PROMO_EXISTS",
            message: `Kode promo ${cleanCode} sudah digunakan.`,
          });
        }
      }
      await ctx.db.patch(args.promoId, {
        code: cleanCode,
        discountType: args.discountType,
        discountValue: Math.round(args.discountValue),
        applicablePlans: plans,
        applicableCycles: cycles,
        maxUses: Math.max(1, Math.round(args.maxUses)),
        maxUsesPerUser: Math.max(1, Math.round(args.maxUsesPerUser)),
        minTransactionAmount: Math.max(0, Math.round(args.minTransactionAmount)),
        endDate: args.endDate,
        isActive: args.isActive,
      });

      await writeAdminAuditLog(ctx, admin, {
        action: "PROMO_UPDATED",
        targetType: "promoCode",
        targetId: String(args.promoId),
        summary: `Perbarui promo ${cleanCode} (${args.discountType === "percentage" ? `${args.discountValue}%` : `Rp${args.discountValue.toLocaleString("id-ID")}`})`,
      });
      return args.promoId;
    }

    const clash = await ctx.db
      .query("promoCodes")
      .withIndex("by_code", (q) => q.eq("code", cleanCode))
      .first();
    if (clash) {
      throw new ConvexError({
        code: "PROMO_EXISTS",
        message: `Kode promo ${cleanCode} sudah terdaftar.`,
      });
    }

    const promoId = await ctx.db.insert("promoCodes", {
      code: cleanCode,
      discountType: args.discountType,
      discountValue: Math.round(args.discountValue),
      applicablePlans: plans,
      applicableCycles: cycles,
      startDate: now,
      endDate: args.endDate,
      maxUses: Math.max(1, Math.round(args.maxUses)),
      currentUses: 0,
      maxUsesPerUser: Math.max(1, Math.round(args.maxUsesPerUser)),
      minTransactionAmount: Math.max(0, Math.round(args.minTransactionAmount)),
      isActive: args.isActive,
      createdAt: now,
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "PROMO_CREATED",
      targetType: "promoCode",
      targetId: String(promoId),
      summary: `Buat kode promo baru ${cleanCode} (${args.discountType === "percentage" ? `${args.discountValue}%` : `Rp${args.discountValue.toLocaleString("id-ID")}`})`,
    });

    return promoId;
  },
});

export const togglePromoCodeActive = mutation({
  args: {
    promoId: v.id("promoCodes"),
    isActive: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { promoId, isActive }) => {
    const admin = await requireSuperAdmin(ctx);
    const promo = await ctx.db.get(promoId);
    if (!promo) {
      throw new ConvexError({ code: "PROMO_NOT_FOUND", message: "Kode promo tidak ditemukan." });
    }
    await ctx.db.patch(promoId, { isActive });
    await writeAdminAuditLog(ctx, admin, {
      action: isActive ? "PROMO_ENABLED" : "PROMO_DISABLED",
      targetType: "promoCode",
      targetId: String(promoId),
      summary: `${isActive ? "Aktifkan" : "Nonaktifkan"} kode promo ${promo.code}`,
    });
    return null;
  },
});

// ============================================================================
// 6. GLOBAL ANNOUNCEMENTS, MAINTENANCE & AUDIT LOGS
// ============================================================================

export const listAnnouncements = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const rows = await ctx.db.query("systemAnnouncements").collect();
    return [...rows]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((a) => ({
        id: a._id,
        title: a.title,
        message: a.message,
        variant: a.variant,
        targetPlans: a.targetPlans,
        ctaLabel: a.ctaLabel || "",
        ctaAction: a.ctaAction,
        ctaUrl: a.ctaUrl || "",
        isActive: a.isActive,
        startsAt: a.startsAt ?? null,
        endsAt: a.endsAt ?? null,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }));
  },
});

export const upsertAnnouncement = mutation({
  args: {
    announcementId: v.optional(v.id("systemAnnouncements")),
    title: v.string(),
    message: v.string(),
    variant: v.union(v.literal("info"), v.literal("promo"), v.literal("warning")),
    targetPlans: v.array(v.string()),
    ctaLabel: v.optional(v.string()),
    ctaAction: v.union(
      v.literal("none"),
      v.literal("upgrade"),
      v.literal("support"),
      v.literal("url")
    ),
    ctaUrl: v.optional(v.string()),
    isActive: v.boolean(),
  },
  returns: v.id("systemAnnouncements"),
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const title = args.title.trim().slice(0, 120);
    const message = args.message.trim().slice(0, 360);
    if (!title || !message) {
      throw new ConvexError({
        code: "INVALID_ANNOUNCEMENT",
        message: "Judul dan isi pengumuman wajib diisi.",
      });
    }
    const now = Date.now();
    const targetPlans = args.targetPlans.length ? args.targetPlans : ["all"];

    if (args.announcementId) {
      await ctx.db.patch(args.announcementId, {
        title,
        message,
        variant: args.variant,
        targetPlans,
        ctaLabel: args.ctaLabel?.trim().slice(0, 40) || undefined,
        ctaAction: args.ctaAction,
        ctaUrl: args.ctaUrl?.trim().slice(0, 260) || undefined,
        isActive: args.isActive,
        updatedAt: now,
      });
      await writeAdminAuditLog(ctx, admin, {
        action: "ANNOUNCEMENT_UPDATED",
        targetType: "systemAnnouncement",
        targetId: String(args.announcementId),
        summary: `Perbarui pengumuman "${title}" (${args.isActive ? "Aktif" : "Nonaktif"})`,
      });
      return args.announcementId;
    }

    const id = await ctx.db.insert("systemAnnouncements", {
      title,
      message,
      variant: args.variant,
      targetPlans,
      ctaLabel: args.ctaLabel?.trim().slice(0, 40) || undefined,
      ctaAction: args.ctaAction,
      ctaUrl: args.ctaUrl?.trim().slice(0, 260) || undefined,
      isActive: args.isActive,
      createdBy: admin._id,
      createdAt: now,
      updatedAt: now,
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "ANNOUNCEMENT_CREATED",
      targetType: "systemAnnouncement",
      targetId: String(id),
      summary: `Terbitkan pengumuman "${title}"`,
    });

    return id;
  },
});

export const deleteAnnouncement = mutation({
  args: {
    announcementId: v.id("systemAnnouncements"),
  },
  returns: v.null(),
  handler: async (ctx, { announcementId }) => {
    const admin = await requireSuperAdmin(ctx);
    const existing = await ctx.db.get(announcementId);
    if (!existing) return null;
    await ctx.db.delete(announcementId);
    await writeAdminAuditLog(ctx, admin, {
      action: "ANNOUNCEMENT_DELETED",
      targetType: "systemAnnouncement",
      targetId: String(announcementId),
      summary: `Hapus pengumuman "${existing.title}"`,
    });
    return null;
  },
});

export const getSystemSettings = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const row = await ctx.db
      .query("systemSettings")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();
    return {
      maintenanceMode: Boolean(row?.maintenanceMode),
      maintenanceMessage:
        row?.maintenanceMessage ||
        "Sistem sedang dalam pemeliharaan terjadwal. Silakan kembali beberapa saat lagi.",
      supportOnline: row?.supportOnline ?? true,
      supportHoursText: row?.supportHoursText || "Senin - Minggu · 09:00 - 21:00 WIB",
      updatedAt: row?.updatedAt || null,
    };
  },
});

export const updateSystemSettings = mutation({
  args: {
    maintenanceMode: v.boolean(),
    maintenanceMessage: v.string(),
    supportOnline: v.boolean(),
    supportHoursText: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const now = Date.now();
    const existing = await ctx.db
      .query("systemSettings")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .first();

    const payload = {
      key: "global" as const,
      maintenanceMode: args.maintenanceMode,
      maintenanceMessage:
        args.maintenanceMessage.trim().slice(0, 320) ||
        "Sistem sedang dalam pemeliharaan terjadwal.",
      supportOnline: args.supportOnline,
      supportHoursText:
        args.supportHoursText.trim().slice(0, 120) ||
        "Senin - Minggu · 09:00 - 21:00 WIB",
      updatedBy: admin._id,
      updatedAt: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert("systemSettings", payload);
    }

    await writeAdminAuditLog(ctx, admin, {
      action: "SYSTEM_SETTINGS_UPDATED",
      targetType: "systemSettings",
      targetId: "global",
      summary: `Maintenance: ${args.maintenanceMode ? "AKTIF" : "Nonaktif"} · Support: ${args.supportOnline ? "Online" : "Offline"}`,
    });

    return null;
  },
});

export const listAuditLogs = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const logs = await ctx.db
      .query("adminAuditLogs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(120);
    return logs.map((l) => ({
      id: l._id,
      adminEmail: l.adminEmail,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId || "",
      summary: l.summary,
      createdAt: l.createdAt,
    }));
  },
});
