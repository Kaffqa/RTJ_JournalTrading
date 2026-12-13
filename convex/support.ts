import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  requireSuperAdmin,
  requireUserId,
  writeAdminAuditLog,
} from "./lib/authGuard";
import { resolveEffectiveAccess } from "./lib/planGuard";
import { enforceRateLimit } from "./lib/rateLimit";

const vCategory = v.union(
  v.literal("billing"),
  v.literal("bug"),
  v.literal("account"),
  v.literal("general")
);

const vThreadStatus = v.union(
  v.literal("open"),
  v.literal("waiting_user"),
  v.literal("resolved")
);

const DEFAULT_SUPPORT_HOURS = "Senin - Minggu · 09:00 - 21:00 WIB";

const CATEGORY_LABELS: Record<
  "billing" | "bug" | "account" | "general",
  string
> = {
  billing: "Pembayaran & Paket",
  bug: "Bug / Error",
  account: "Akun & Login",
  general: "Pertanyaan Umum",
};

function makePreview(body: string, hasAttachment: boolean): string {
  const trimmed = body.trim().replace(/\s+/g, " ");
  if (trimmed) {
    return trimmed.length > 110 ? `${trimmed.slice(0, 107)}...` : trimmed;
  }
  return hasAttachment ? "[Lampiran Screenshot]" : "";
}

// ============================================================================
// USER-FACING SUPPORT CHAT (REAL-TIME, ISOLATED PER USER)
// ============================================================================

export const getMySupportSummary = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const [threads, sysSettings] = await Promise.all([
      ctx.db
        .query("supportThreads")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("systemSettings")
        .withIndex("by_key", (q) => q.eq("key", "global"))
        .first(),
    ]);

    const sorted = [...threads].sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    const active = sorted.find((t) => t.status !== "resolved") || null;
    const latest = active || sorted[0] || null;
    const unreadByUser = sorted.reduce((acc, t) => acc + (t.unreadByUser || 0), 0);

    return {
      activeThreadId: active ? active._id : null,
      latestThreadId: latest ? latest._id : null,
      latestStatus: latest ? latest.status : null,
      latestCategory: latest ? latest.category : "general",
      unreadByUser,
      totalThreads: sorted.length,
      supportOnline: sysSettings?.supportOnline ?? true,
      supportHoursText: sysSettings?.supportHoursText || DEFAULT_SUPPORT_HOURS,
    };
  },
});

export const getMySupportConversation = query({
  args: {
    threadId: v.optional(v.id("supportThreads")),
  },
  handler: async (ctx, { threadId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const [threads, sysSettings] = await Promise.all([
      ctx.db
        .query("supportThreads")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("systemSettings")
        .withIndex("by_key", (q) => q.eq("key", "global"))
        .first(),
    ]);

    const sorted = [...threads].sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    let selected = threadId
      ? sorted.find((t) => t._id === threadId) || null
      : sorted.find((t) => t.status !== "resolved") || sorted[0] || null;

    if (threadId && !selected) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Percakapan tidak ditemukan atau bukan milik akun Anda.",
      });
    }

    const rawMessages = selected
      ? await ctx.db
          .query("supportMessages")
          .withIndex("by_thread_createdAt", (q) => q.eq("threadId", selected!._id))
          .collect()
      : [];

    const messages = await Promise.all(
      rawMessages.map(async (m) => ({
        id: m._id,
        senderRole: m.senderRole,
        body: m.body,
        attachmentUrl: m.attachmentStorageId
          ? await ctx.storage.getUrl(m.attachmentStorageId)
          : null,
        createdAt: m.createdAt,
      }))
    );

    const activeThread = sorted.find((t) => t.status !== "resolved") || null;

    return {
      activeThreadId: activeThread ? activeThread._id : null,
      currentThread: selected
        ? {
            id: selected._id,
            status: selected.status,
            category: selected.category,
            subject: selected.subject,
            unreadByUser: selected.unreadByUser,
            lastMessageAt: selected.lastMessageAt,
            createdAt: selected.createdAt,
          }
        : null,
      messages,
      threads: sorted.slice(0, 12).map((t) => ({
        id: t._id,
        status: t.status,
        category: t.category,
        subject: t.subject,
        lastMessagePreview: t.lastMessagePreview,
        lastMessageAt: t.lastMessageAt,
        unreadByUser: t.unreadByUser,
      })),
      supportOnline: sysSettings?.supportOnline ?? true,
      supportHoursText: sysSettings?.supportHoursText || DEFAULT_SUPPORT_HOURS,
    };
  },
});

export const sendUserMessage = mutation({
  args: {
    body: v.string(),
    category: v.optional(vCategory),
    contextPath: v.optional(v.string()),
    attachmentStorageId: v.optional(v.id("_storage")),
    startFresh: v.optional(v.boolean()),
  },
  returns: v.object({
    threadId: v.id("supportThreads"),
    messageId: v.id("supportMessages"),
  }),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "Akun tidak ditemukan." });
    }

    await enforceRateLimit(ctx, {
      key: `support:${String(userId)}`,
      maxRequests: 10,
      windowMs: 60_000,
      errorMessage: "Terlalu banyak pesan dalam 1 menit. Tunggu sebentar sebelum mengirim lagi.",
    });

    const cleanBody = args.body.trim().slice(0, 2000);
    if (!cleanBody && !args.attachmentStorageId) {
      throw new ConvexError({
        code: "INVALID_MESSAGE",
        message: "Tulis pesan atau lampirkan screenshot terlebih dahulu.",
      });
    }

    if (args.attachmentStorageId) {
      const ownership = await ctx.db
        .query("userFiles")
        .withIndex("by_storage", (q) => q.eq("storageId", args.attachmentStorageId!))
        .first();
      if (!ownership || ownership.userId !== userId) {
        throw new ConvexError({
          code: "FORBIDDEN",
          message: "Lampiran gambar tidak valid atau bukan milik akun Anda.",
        });
      }
    }

    const now = Date.now();
    const access = await resolveEffectiveAccess(ctx, userId, user.createdAt, now);
    const category = args.category || "general";
    const preview = makePreview(cleanBody, Boolean(args.attachmentStorageId));
    const safePath = args.contextPath ? args.contextPath.slice(0, 140) : undefined;

    const existingThreads = await ctx.db
      .query("supportThreads")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const openThread = existingThreads
      .filter((t) => t.status !== "resolved")
      .sort((a, b) => b.lastMessageAt - a.lastMessageAt)[0];

    let threadId: Id<"supportThreads">;
    let isNewThread = false;

    if (openThread && !args.startFresh) {
      threadId = openThread._id;
      await ctx.db.patch(threadId, {
        status: "open",
        category: args.category ?? openThread.category,
        lastMessagePreview: preview,
        lastMessageAt: now,
        lastSenderRole: "USER",
        unreadByAdmin: (openThread.unreadByAdmin || 0) + 1,
        unreadByUser: 0,
        lastContextPath: safePath ?? openThread.lastContextPath,
        userPlanSnapshot: access.plan,
        updatedAt: now,
      });
    } else {
      isNewThread = true;
      const subject =
        cleanBody.length > 0
          ? `${CATEGORY_LABELS[category]} — ${cleanBody.slice(0, 52)}`
          : `${CATEGORY_LABELS[category]} — Lampiran Screenshot`;
      threadId = await ctx.db.insert("supportThreads", {
        userId,
        status: "open",
        category,
        subject,
        lastMessagePreview: preview,
        lastMessageAt: now,
        lastSenderRole: "USER",
        unreadByAdmin: 1,
        unreadByUser: 0,
        lastContextPath: safePath,
        userPlanSnapshot: access.plan,
        createdAt: now,
        updatedAt: now,
      });
    }

    const messageId = await ctx.db.insert("supportMessages", {
      threadId,
      userId,
      senderId: userId,
      senderRole: "USER",
      body: cleanBody,
      attachmentStorageId: args.attachmentStorageId,
      createdAt: now,
    });

    if (isNewThread) {
      const sysSettings = await ctx.db
        .query("systemSettings")
        .withIndex("by_key", (q) => q.eq("key", "global"))
        .first();
      const supportOnline = sysSettings?.supportOnline ?? true;
      const supportHours = sysSettings?.supportHoursText || DEFAULT_SUPPORT_HOURS;
      const autoGreeting = supportOnline
        ? "Terima kasih telah menghubungi Tim Road To Journal. Pesan Anda sudah kami terima dan Admin akan segera membalas secepatnya. Jika terkait pembayaran atau kendala teknis, silakan lampirkan screenshot di chat ini."
        : `Terima kasih telah menghubungi Tim Road To Journal. Saat ini tim sedang di luar jam operasional (${supportHours}). Pesan Anda sudah tersimpan dan Admin akan segera membalas begitu kami kembali online.`;

      await ctx.db.insert("supportMessages", {
        threadId,
        userId,
        senderId: userId,
        senderRole: "ADMIN",
        body: autoGreeting,
        createdAt: now + 1,
      });
    }

    return { threadId, messageId };
  },
});

export const markUserThreadRead = mutation({
  args: {
    threadId: v.optional(v.id("supportThreads")),
  },
  returns: v.null(),
  handler: async (ctx, { threadId }) => {
    const userId = await requireUserId(ctx);
    if (threadId) {
      const thread = await ctx.db.get(threadId);
      if (thread && thread.userId === userId && thread.unreadByUser > 0) {
        await ctx.db.patch(threadId, { unreadByUser: 0 });
      }
      return null;
    }

    const threads = await ctx.db
      .query("supportThreads")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    await Promise.all(
      threads
        .filter((t) => t.unreadByUser > 0)
        .map((t) => ctx.db.patch(t._id, { unreadByUser: 0 }))
    );
    return null;
  },
});

// ============================================================================
// ADMIN-FACING LIVE SUPPORT INBOX (STRICT SUPER_ADMIN GUARD)
// ============================================================================

export const adminGetUnreadSupportCount = query({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const threads = await ctx.db.query("supportThreads").collect();
    let unreadMessages = 0;
    let openThreads = 0;
    let proUnreadThreads = 0;

    for (const t of threads) {
      unreadMessages += t.unreadByAdmin || 0;
      if (t.status === "open") openThreads += 1;
      if (t.unreadByAdmin > 0 && t.userPlanSnapshot === "pro") {
        proUnreadThreads += 1;
      }
    }

    return {
      unreadMessages,
      openThreads,
      proUnreadThreads,
      totalThreads: threads.length,
    };
  },
});

export const adminListThreads = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("open"),
        v.literal("waiting_user"),
        v.literal("resolved")
      )
    ),
    proOnly: v.optional(v.boolean()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);

    const statusFilter = args.status || "all";
    const threads =
      statusFilter === "all"
        ? await ctx.db
            .query("supportThreads")
            .withIndex("by_lastMessageAt")
            .order("desc")
            .take(150)
        : await ctx.db
            .query("supportThreads")
            .withIndex("by_status_lastMessageAt", (q) => q.eq("status", statusFilter))
            .order("desc")
            .take(150);

    const now = Date.now();
    const enriched = await Promise.all(
      threads.map(async (t) => {
        const [u, access] = await Promise.all([
          ctx.db.get(t.userId),
          resolveEffectiveAccess(ctx, t.userId, t.createdAt, now),
        ]);
        const avatarStorageUrl = u?.avatarStorageId
          ? await ctx.storage.getUrl(u.avatarStorageId)
          : null;
        return {
          id: t._id,
          userId: t.userId,
          userName: u?.name || u?.username || "Trader",
          userEmail: u?.email || "",
          userAvatar: avatarStorageUrl || u?.image || "",
          userPlan: access.plan,
          isSuspended: Boolean(u?.isSuspended),
          status: t.status,
          category: t.category,
          subject: t.subject,
          lastMessagePreview: t.lastMessagePreview,
          lastMessageAt: t.lastMessageAt,
          lastSenderRole: t.lastSenderRole,
          unreadByAdmin: t.unreadByAdmin,
          lastContextPath: t.lastContextPath || "",
          createdAt: t.createdAt,
        };
      })
    );

    const qText = (args.search || "").trim().toLowerCase();
    return enriched.filter((item) => {
      if (args.proOnly && item.userPlan !== "pro") return false;
      if (!qText) return true;
      return (
        item.userName.toLowerCase().includes(qText) ||
        item.userEmail.toLowerCase().includes(qText) ||
        item.subject.toLowerCase().includes(qText) ||
        item.lastMessagePreview.toLowerCase().includes(qText)
      );
    });
  },
});

export const adminGetThreadDetail = query({
  args: {
    threadId: v.id("supportThreads"),
  },
  handler: async (ctx, { threadId }) => {
    await requireSuperAdmin(ctx);

    const thread = await ctx.db.get(threadId);
    if (!thread) return null;

    const now = Date.now();
    const [u, access, rawMessages, accounts, trades, payments, grants] =
      await Promise.all([
        ctx.db.get(thread.userId),
        resolveEffectiveAccess(ctx, thread.userId, thread.createdAt, now),
        ctx.db
          .query("supportMessages")
          .withIndex("by_thread_createdAt", (q) => q.eq("threadId", thread._id))
          .collect(),
        ctx.db
          .query("tradingAccounts")
          .withIndex("by_user", (q) => q.eq("userId", thread.userId))
          .collect(),
        ctx.db
          .query("trades")
          .withIndex("by_user_date", (q) => q.eq("userId", thread.userId))
          .collect(),
        ctx.db
          .query("payments")
          .withIndex("by_user", (q) => q.eq("userId", thread.userId))
          .collect(),
        ctx.db
          .query("freeAccessGrants")
          .withIndex("by_user", (q) => q.eq("userId", thread.userId))
          .collect(),
      ]);

    const avatarStorageUrl = u?.avatarStorageId
      ? await ctx.storage.getUrl(u.avatarStorageId)
      : null;

    const messages = await Promise.all(
      rawMessages.map(async (m) => ({
        id: m._id,
        senderRole: m.senderRole,
        body: m.body,
        attachmentUrl: m.attachmentStorageId
          ? await ctx.storage.getUrl(m.attachmentStorageId)
          : null,
        createdAt: m.createdAt,
      }))
    );

    const recentPayments = [...payments]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 5)
      .map((p) => ({
        id: p._id,
        invoiceNumber: p.invoiceNumber,
        planId: p.planId,
        bill: p.bill,
        amount: p.amount,
        method: p.method,
        status: p.status,
        promoCode: p.promoCode || "",
        createdAt: p.createdAt,
        paidAt: p.paidAt || null,
      }));

    const activeGrants = grants
      .filter((g) => g.status === "active" && (!g.expirationDate || g.expirationDate > now))
      .map((g) => ({
        id: g._id,
        planId: g.planId,
        durationType: g.durationType,
        expirationDate: g.expirationDate ?? null,
        reason: g.reason,
      }));

    return {
      thread: {
        id: thread._id,
        status: thread.status,
        category: thread.category,
        subject: thread.subject,
        unreadByAdmin: thread.unreadByAdmin,
        lastContextPath: thread.lastContextPath || "",
        lastMessageAt: thread.lastMessageAt,
        createdAt: thread.createdAt,
      },
      user: {
        id: thread.userId,
        name: u?.name || u?.username || "Trader",
        username: u?.username || "",
        email: u?.email || "",
        role: u?.role || "USER",
        isSuspended: Boolean(u?.isSuspended),
        suspendReason: u?.suspendReason || "",
        avatarUrl: avatarStorageUrl || u?.image || "",
        plan: access.plan,
        bill: access.bill,
        isLifetimeActive: access.isLifetimeActive,
        accountCount: accounts.length,
        tradeCount: trades.length,
        createdAt: u?.createdAt || thread.createdAt,
      },
      messages,
      recentPayments,
      activeGrants,
    };
  },
});

export const adminMarkThreadRead = mutation({
  args: {
    threadId: v.id("supportThreads"),
  },
  returns: v.null(),
  handler: async (ctx, { threadId }) => {
    await requireSuperAdmin(ctx);
    const thread = await ctx.db.get(threadId);
    if (thread && thread.unreadByAdmin > 0) {
      await ctx.db.patch(threadId, { unreadByAdmin: 0 });
    }
    return null;
  },
});

export const adminReplyThread = mutation({
  args: {
    threadId: v.id("supportThreads"),
    body: v.string(),
    attachmentStorageId: v.optional(v.id("_storage")),
  },
  returns: v.id("supportMessages"),
  handler: async (ctx, args) => {
    const admin = await requireSuperAdmin(ctx);
    const thread = await ctx.db.get(args.threadId);
    if (!thread) {
      throw new ConvexError({
        code: "THREAD_NOT_FOUND",
        message: "Percakapan support tidak ditemukan.",
      });
    }

    const cleanBody = args.body.trim().slice(0, 3000);
    if (!cleanBody && !args.attachmentStorageId) {
      throw new ConvexError({
        code: "INVALID_MESSAGE",
        message: "Isi balasan tidak boleh kosong.",
      });
    }

    if (args.attachmentStorageId) {
      const ownership = await ctx.db
        .query("userFiles")
        .withIndex("by_storage", (q) => q.eq("storageId", args.attachmentStorageId!))
        .first();
      if (!ownership || ownership.userId !== admin._id) {
        throw new ConvexError({
          code: "FORBIDDEN",
          message: "Lampiran gambar tidak valid.",
        });
      }
    }

    const now = Date.now();
    const preview = makePreview(cleanBody, Boolean(args.attachmentStorageId));

    const messageId = await ctx.db.insert("supportMessages", {
      threadId: thread._id,
      userId: thread.userId,
      senderId: admin._id,
      senderRole: "ADMIN",
      body: cleanBody,
      attachmentStorageId: args.attachmentStorageId,
      createdAt: now,
    });

    await ctx.db.patch(thread._id, {
      status: "waiting_user",
      lastMessagePreview: preview,
      lastMessageAt: now,
      lastSenderRole: "ADMIN",
      unreadByAdmin: 0,
      unreadByUser: (thread.unreadByUser || 0) + 1,
      updatedAt: now,
    });

    return messageId;
  },
});

export const adminUpdateThreadStatus = mutation({
  args: {
    threadId: v.id("supportThreads"),
    status: vThreadStatus,
  },
  returns: v.null(),
  handler: async (ctx, { threadId, status }) => {
    const admin = await requireSuperAdmin(ctx);
    const thread = await ctx.db.get(threadId);
    if (!thread) {
      throw new ConvexError({
        code: "THREAD_NOT_FOUND",
        message: "Percakapan support tidak ditemukan.",
      });
    }

    await ctx.db.patch(threadId, {
      status,
      unreadByAdmin: status === "resolved" ? 0 : thread.unreadByAdmin,
      updatedAt: Date.now(),
    });

    await writeAdminAuditLog(ctx, admin, {
      action: "SUPPORT_STATUS_CHANGED",
      targetType: "supportThread",
      targetId: String(threadId),
      summary: `Ubah status percakapan "${thread.subject.slice(0, 60)}" menjadi ${status}`,
    });

    return null;
  },
});
