import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const vBrokerConfig = v.object({
  name: v.string(),
  ab: v.string(),
  c: v.string(),
  type: v.union(v.literal("mt"), v.literal("api"), v.literal("csv")),
  login: v.optional(v.string()),
  server: v.optional(v.string()),
  auto: v.boolean(),
  demo: v.boolean(),
  err: v.optional(v.number()),
  last: v.number(),
  log: v.array(v.object({ t: v.number(), m: v.string() })),
  rid: v.optional(v.string()),
});

export const vProTradeFields = v.object({
  ac: v.optional(v.string()),
  tt: v.optional(v.string()),
  plan: v.optional(v.string()),
  prr: v.optional(v.string()),
  et: v.optional(v.string()),
  xt: v.optional(v.string()),
  par: v.optional(v.array(v.string())),
  add: v.optional(v.array(v.string())),
  mae: v.optional(v.string()),
  mfe: v.optional(v.string()),
  xr: v.optional(v.string()),
  pb: v.optional(v.string()),
  lq: v.optional(v.array(v.string())),
  cf: v.optional(v.array(v.string())),
  cm: v.optional(v.array(v.string())),
  bn: v.optional(v.array(v.string())),
  pl: v.optional(v.string()),
  ps: v.optional(v.array(v.string())),
  ng: v.optional(v.array(v.string())),
  gr: v.optional(v.string()),
});

export const vAppSettings = v.object({
  dir: v.union(v.literal("Buy"), v.literal("Sell")),
  sess: v.string(),
  emo: v.string(),
  start: v.string(),
  hide: v.number(),
  tz: v.string(),
  df: v.string(),
  nt: v.object({
    dd: v.number(),
    tg: v.number(),
    cf: v.number(),
  }),
});

export const vCustomChipStore = v.object({
  ex: v.optional(v.array(v.string())),
  pb: v.optional(v.array(v.string())),
  lq: v.optional(v.array(v.string())),
  cf: v.optional(v.array(v.string())),
  cm: v.optional(v.array(v.string())),
  bn: v.optional(v.array(v.string())),
  ps: v.optional(v.array(v.string())),
  ng: v.optional(v.array(v.string())),
});

export default defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    username: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerified: v.optional(v.boolean()),
    requireEmailVerification: v.optional(v.boolean()),
    hasPassword: v.optional(v.boolean()),
    image: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    role: v.union(v.literal("USER"), v.literal("SUPER_ADMIN")),
    isSuspended: v.optional(v.boolean()),
    suspendReason: v.optional(v.string()),
    currency: v.string(),
    country: v.string(),
    theme: v.union(v.literal("dark"), v.literal("light")),
    language: v.union(v.literal("id"), v.literal("en")),
    activeAccountName: v.string(),
    settings: vAppSettings,
    customChips: v.optional(vCustomChipStore),
    customNoteTags: v.optional(v.array(v.string())),
    tradeCount: v.optional(v.number()),
    fileCount: v.optional(v.number()),
    lastSignInAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_username", ["username"]),

  tradingAccounts: defineTable({
    userId: v.id("users"),
    name: v.string(),
    bal: v.number(),
    dd: v.number(),
    ddd: v.optional(v.number()),
    type: v.union(
      v.literal("Funded Account"),
      v.literal("Evaluation"),
      v.literal("Personal Account"),
      v.literal("Demo")
    ),
    ddType: v.union(v.literal("static"), v.literal("trailing")),
    target: v.number(),
    br: v.optional(vBrokerConfig),
    sortOrder: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_name", ["userId", "name"]),

  trades: defineTable({
    userId: v.id("users"),
    accountId: v.id("tradingAccounts"),
    clientId: v.number(),
    bid: v.optional(v.string()),
    src: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("csv"),
        v.literal("broker"),
        v.literal("voice")
      )
    ),
    sym: v.string(),
    dir: v.union(v.literal("Buy"), v.literal("Sell")),
    date: v.string(),
    entry: v.union(v.string(), v.number()),
    exit: v.union(v.string(), v.number()),
    sl: v.union(v.string(), v.number()),
    tp: v.union(v.string(), v.number()),
    pnl: v.number(),
    rr: v.number(),
    lot: v.number(),
    sess: v.string(),
    emo: v.string(),
    conf: v.array(v.string()),
    strat: v.string(),
    note: v.string(),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageUrls: v.optional(v.array(v.string())),
    shotStorageId: v.optional(v.id("_storage")),
    shotUrl: v.optional(v.string()),
    f: v.optional(vProTradeFields),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_account", ["userId", "accountId"])
    .index("by_user_account_clientId", ["userId", "accountId", "clientId"])
    .index("by_user_account_bid", ["userId", "accountId", "bid"])
    .index("by_user_date", ["userId", "date"]),

  notes: defineTable({
    userId: v.id("users"),
    clientId: v.number(),
    title: v.string(),
    body: v.string(),
    bodyHtml: v.optional(v.string()),
    tags: v.array(v.string()),
    imageStorageIds: v.optional(v.array(v.id("_storage"))),
    imageUrls: v.optional(v.array(v.string())),
    pin: v.number(),
    ts: v.number(),
    up: v.number(),
    cm: v.array(v.object({ t: v.string(), ts: v.number() })),
  })
    .index("by_user", ["userId"])
    .index("by_user_clientId", ["userId", "clientId"]),

  psychologyLogs: defineTable({
    userId: v.id("users"),
    clientId: v.number(),
    date: v.string(),
    emo: v.string(),
    score: v.number(),
    revenge: v.boolean(),
    note: v.string(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_date", ["userId", "date"])
    .index("by_user_clientId", ["userId", "clientId"]),

  strategyRules: defineTable({
    userId: v.id("users"),
    strategyName: v.string(),
    rules: v.string(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_strategy", ["userId", "strategyName"]),

  economicNews: defineTable({
    userId: v.optional(v.id("users")),
    date: v.string(),
    time: v.string(),
    cur: v.string(),
    ev: v.string(),
    imp: v.union(v.literal("High"), v.literal("Medium"), v.literal("Low")),
    act: v.string(),
    fc: v.string(),
    pv: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_user_date", ["userId", "date"])
    .index("by_date", ["date"]),

  subscriptions: defineTable({
    userId: v.id("users"),
    planId: v.union(v.literal("free"), v.literal("plus"), v.literal("pro")),
    bill: v.union(v.literal("month"), v.literal("year"), v.literal("life")),
    status: v.union(
      v.literal("trial"),
      v.literal("active"),
      v.literal("canceled"),
      v.literal("expired")
    ),
    since: v.number(),
    trialEndsAt: v.number(),
    currentPeriodEnd: v.optional(v.number()),
    expiryReminderSentFor: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status"]),

  // Foundation tables reserved for Tahap 3-5
  freeAccessGrants: defineTable({
    userId: v.id("users"),
    planId: v.union(v.literal("free"), v.literal("plus"), v.literal("pro")),
    durationType: v.string(),
    durationDays: v.optional(v.number()),
    startDate: v.number(),
    expirationDate: v.optional(v.number()),
    reason: v.string(),
    status: v.union(v.literal("active"), v.literal("revoked"), v.literal("expired")),
    grantedBy: v.optional(v.id("users")),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),

  promoCodes: defineTable({
    code: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    applicablePlans: v.array(v.string()),
    applicableCycles: v.array(v.string()),
    startDate: v.number(),
    endDate: v.optional(v.number()),
    maxUses: v.number(),
    currentUses: v.number(),
    maxUsesPerUser: v.number(),
    minTransactionAmount: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
  }).index("by_code", ["code"]),

  promoRedemptions: defineTable({
    promoId: v.id("promoCodes"),
    userId: v.id("users"),
    paymentId: v.optional(v.id("payments")),
    discountAmount: v.number(),
    redeemedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_promo_user", ["promoId", "userId"]),

  payments: defineTable({
    userId: v.id("users"),
    invoiceNumber: v.string(),
    planId: v.union(v.literal("plus"), v.literal("pro")),
    bill: v.union(v.literal("month"), v.literal("year"), v.literal("life")),
    amount: v.number(),
    originalAmount: v.number(),
    discountAmount: v.number(),
    promoCode: v.optional(v.string()),
    method: v.string(),
    channel: v.optional(v.string()),
    status: v.union(v.literal("pending"), v.literal("paid"), v.literal("expired"), v.literal("failed")),
    gateway: v.string(),
    gatewayReference: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
    vaNumber: v.optional(v.string()),
    bankCode: v.optional(v.string()),
    billKey: v.optional(v.string()),
    billerCode: v.optional(v.string()),
    qrUrl: v.optional(v.string()),
    qrString: v.optional(v.string()),
    deeplinkUrl: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_invoice", ["invoiceNumber"])
    .index("by_idempotency", ["idempotencyKey"])
    .index("by_status", ["status"]),

  invoices: defineTable({
    paymentId: v.id("payments"),
    userId: v.id("users"),
    invoiceNumber: v.string(),
    customerName: v.string(),
    customerEmail: v.string(),
    itemsJson: v.string(),
    totalAmount: v.number(),
    issuedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_invoice", ["invoiceNumber"]),

  brokerConnections: defineTable({
    userId: v.id("users"),
    accountId: v.id("tradingAccounts"),
    platform: v.string(),
    syncMode: v.optional(v.union(v.literal("webhook"), v.literal("api"))),
    server: v.optional(v.string()),
    serverUrl: v.optional(v.string()),
    loginNumber: v.optional(v.string()),
    encryptedToken: v.optional(v.string()),
    tokenHash: v.optional(v.string()),
    tokenPrefix: v.optional(v.string()),
    apiKeyMask: v.optional(v.string()),
    status: v.string(),
    autoSync: v.boolean(),
    lastSync: v.optional(v.number()),
    lastError: v.optional(v.string()),
    lastImportedCount: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_account", ["accountId"])
    .index("by_tokenHash", ["tokenHash"]),

  syncLogs: defineTable({
    userId: v.id("users"),
    connectionId: v.id("brokerConnections"),
    platform: v.optional(v.string()),
    trigger: v.optional(
      v.union(v.literal("webhook"), v.literal("manual"), v.literal("cron"))
    ),
    status: v.string(),
    message: v.string(),
    importedCount: v.number(),
    createdAt: v.number(),
  })
    .index("by_connection", ["connectionId"])
    .index("by_user_createdAt", ["userId", "createdAt"]),

  emailOtps: defineTable({
    email: v.string(),
    userId: v.optional(v.id("users")),
    purpose: v.union(v.literal("verify_email"), v.literal("reset_password")),
    codeHash: v.string(),
    attempts: v.number(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_email_purpose", ["email", "purpose"])
    .index("by_expires", ["expiresAt"]),

  userFiles: defineTable({
    userId: v.id("users"),
    storageId: v.id("_storage"),
    createdAt: v.number(),
  })
    .index("by_storage", ["storageId"])
    .index("by_user", ["userId"]),

  supportThreads: defineTable({
    userId: v.id("users"),
    status: v.union(
      v.literal("open"),
      v.literal("waiting_user"),
      v.literal("resolved")
    ),
    category: v.union(
      v.literal("billing"),
      v.literal("bug"),
      v.literal("account"),
      v.literal("general")
    ),
    subject: v.string(),
    lastMessagePreview: v.string(),
    lastMessageAt: v.number(),
    lastSenderRole: v.union(v.literal("USER"), v.literal("ADMIN")),
    unreadByAdmin: v.number(),
    unreadByUser: v.number(),
    lastContextPath: v.optional(v.string()),
    userPlanSnapshot: v.union(
      v.literal("free"),
      v.literal("plus"),
      v.literal("pro")
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_status_lastMessageAt", ["status", "lastMessageAt"])
    .index("by_lastMessageAt", ["lastMessageAt"]),

  supportMessages: defineTable({
    threadId: v.id("supportThreads"),
    userId: v.id("users"),
    senderId: v.id("users"),
    senderRole: v.union(v.literal("USER"), v.literal("ADMIN")),
    body: v.string(),
    attachmentStorageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
  })
    .index("by_thread_createdAt", ["threadId", "createdAt"])
    .index("by_user", ["userId"]),

  systemAnnouncements: defineTable({
    title: v.string(),
    message: v.string(),
    variant: v.union(
      v.literal("info"),
      v.literal("promo"),
      v.literal("warning")
    ),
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
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_active", ["isActive"]),

  systemSettings: defineTable({
    key: v.literal("global"),
    maintenanceMode: v.boolean(),
    maintenanceMessage: v.string(),
    supportOnline: v.boolean(),
    supportHoursText: v.string(),
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  adminAuditLogs: defineTable({
    adminId: v.id("users"),
    adminEmail: v.string(),
    action: v.string(),
    targetType: v.string(),
    targetId: v.optional(v.string()),
    summary: v.string(),
    metadataJson: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_admin", ["adminId"]),

  rateLimits: defineTable({
    key: v.string(),
    windowStart: v.number(),
    count: v.number(),
  }).index("by_key", ["key"]),
});
