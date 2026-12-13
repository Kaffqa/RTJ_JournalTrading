import { ConvexError, v } from "convex/values";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { requireUserId } from "./lib/authGuard";
import { normalizeEmail } from "./lib/defaults";
import {
  constantTimeEqual,
  generateOtp6Digits,
  sha256Hex,
} from "./lib/crypto";
import {
  renderPasswordResetEmailHtml,
  renderVerificationEmailHtml,
} from "./lib/emailTemplates";

const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const MIN_PASSWORD_LEN = 8;

function cleanEmailStr(raw: string | undefined | null): string {
  return (normalizeEmail(raw || "") || "").trim().toLowerCase();
}

async function hashOtp(email: string, purpose: string, code: string): Promise<string> {
  return await sha256Hex(`rtj-otp:${purpose}:${email.toLowerCase()}:${code.trim()}`);
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================================
// INTERNAL OTP HELPERS
// ============================================================================

export const getVerificationTargetInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const user = await ctx.db.get(userId);
    if (!user || !user.email) {
      throw new ConvexError({
        code: "USER_NOT_FOUND",
        message: "Akun atau alamat email tidak ditemukan.",
      });
    }
    return {
      userId: user._id,
      email: cleanEmailStr(user.email),
      name: user.name || user.username || "Trader",
      emailVerified: Boolean(user.emailVerified),
    };
  },
});

export const findUserByEmailInternal = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const clean = cleanEmailStr(email);
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", clean))
      .first();
    if (!user) return null;
    return {
      userId: user._id,
      email: clean,
      name: user.name || user.username || "Trader",
      isSuspended: Boolean(user.isSuspended),
    };
  },
});

export const createOtpRecordInternal = internalMutation({
  args: {
    email: v.string(),
    userId: v.optional(v.id("users")),
    purpose: v.union(v.literal("verify_email"), v.literal("reset_password")),
    codeHash: v.string(),
  },
  returns: v.object({
    created: v.boolean(),
    retryAfterSec: v.number(),
  }),
  handler: async (ctx, args) => {
    const cleanEmail = cleanEmailStr(args.email);
    const now = Date.now();
    const existing = await ctx.db
      .query("emailOtps")
      .withIndex("by_email_purpose", (q) =>
        q.eq("email", cleanEmail).eq("purpose", args.purpose)
      )
      .collect();

    const latest = [...existing].sort((a, b) => b.createdAt - a.createdAt)[0];
    if (latest && now - latest.createdAt < OTP_COOLDOWN_MS) {
      const retryAfterSec = Math.ceil(
        (OTP_COOLDOWN_MS - (now - latest.createdAt)) / 1000
      );
      return { created: false, retryAfterSec };
    }

    // Invalidate older unused codes for this email + purpose
    await Promise.all(
      existing
        .filter((row) => !row.usedAt)
        .map((row) => ctx.db.patch(row._id, { usedAt: now }))
    );

    await ctx.db.insert("emailOtps", {
      email: cleanEmail,
      userId: args.userId,
      purpose: args.purpose,
      codeHash: args.codeHash,
      attempts: 0,
      expiresAt: now + OTP_TTL_MS,
      createdAt: now,
    });

    return { created: true, retryAfterSec: 0 };
  },
});

// ============================================================================
// PUBLIC ACTIONS & MUTATIONS — VERIFY EMAIL & CHANGE TYPO EMAIL
// ============================================================================

export const requestEmailVerificationOtp = action({
  args: {},
  returns: v.object({
    sent: v.boolean(),
    alreadyVerified: v.optional(v.boolean()),
    retryAfterSec: v.number(),
    email: v.string(),
  }),
  handler: async (
    ctx
  ): Promise<{
    sent: boolean;
    alreadyVerified?: boolean;
    retryAfterSec: number;
    email: string;
  }> => {
    const target = (await ctx.runQuery(
      internal.emailOtp.getVerificationTargetInternal,
      {}
    )) as {
      userId: Id<"users">;
      email: string;
      name: string;
      emailVerified: boolean;
    };

    if (target.emailVerified) {
      return {
        sent: false,
        alreadyVerified: true,
        retryAfterSec: 0,
        email: target.email,
      };
    }

    const code = generateOtp6Digits();
    const codeHash = await hashOtp(target.email, "verify_email", code);
    const created = (await ctx.runMutation(
      internal.emailOtp.createOtpRecordInternal,
      {
        email: target.email,
        userId: target.userId,
        purpose: "verify_email",
        codeHash,
      }
    )) as { created: boolean; retryAfterSec: number };

    if (!created.created) {
      return {
        sent: false,
        retryAfterSec: created.retryAfterSec,
        email: target.email,
      };
    }

    const html = renderVerificationEmailHtml({
      name: target.name,
      code,
      expiresMinutes: 15,
    });
    const text = `Kode verifikasi Road To Journal Anda: ${code} (berlaku 15 menit). Jangan bagikan kode ini kepada siapa pun.`;

    await ctx.runAction(internal.emailSender.sendBrandedEmail, {
      to: target.email,
      subject: `${code} — Kode Verifikasi Email Road To Journal`,
      html,
      text,
    });

    return {
      sent: true,
      retryAfterSec: 60,
      email: target.email,
    };
  },
});

export const updatePendingVerificationEmail = mutation({
  args: {
    newEmail: v.string(),
  },
  returns: v.object({
    email: v.string(),
  }),
  handler: async (ctx, { newEmail }) => {
    const userId = await requireUserId(ctx);
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "Akun tidak ditemukan." });
    }
    if (user.emailVerified) {
      throw new ConvexError({
        code: "ALREADY_VERIFIED",
        message: "Email akun Anda sudah terverifikasi.",
      });
    }

    const clean = cleanEmailStr(newEmail);
    if (!isValidEmailFormat(clean)) {
      throw new ConvexError({
        code: "INVALID_EMAIL",
        message: "Format alamat email baru tidak valid.",
      });
    }

    const clash = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", clean))
      .first();
    if (clash && clash._id !== user._id) {
      throw new ConvexError({
        code: "EMAIL_TAKEN",
        message: "Email tersebut sudah terdaftar pada akun lain.",
      });
    }

    const now = Date.now();
    // Expire previous pending OTPs for old email
    if (user.email) {
      const oldEmail = cleanEmailStr(user.email);
      const oldOtps = await ctx.db
        .query("emailOtps")
        .withIndex("by_email_purpose", (q) =>
          q.eq("email", oldEmail).eq("purpose", "verify_email")
        )
        .collect();
      await Promise.all(
        oldOtps.filter((o) => !o.usedAt).map((o) => ctx.db.patch(o._id, { usedAt: now }))
      );
    }

    await ctx.db.patch(userId, {
      email: clean,
      emailVerified: false,
      requireEmailVerification: true,
      updatedAt: now,
    });

    return { email: clean };
  },
});

export const verifyEmailOtp = mutation({
  args: {
    code: v.string(),
  },
  returns: v.object({ verified: v.boolean() }),
  handler: async (ctx, { code }) => {
    const userId = await requireUserId(ctx);
    const user = await ctx.db.get(userId);
    if (!user || !user.email) {
      throw new ConvexError({ code: "USER_NOT_FOUND", message: "Akun tidak ditemukan." });
    }
    if (user.emailVerified) {
      return { verified: true };
    }

    const cleanEmail = cleanEmailStr(user.email);
    const cleanCode = code.trim().replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new ConvexError({
        code: "INVALID_OTP",
        message: "Masukkan kode verifikasi 6 digit angka.",
      });
    }

    const now = Date.now();
    const candidates = await ctx.db
      .query("emailOtps")
      .withIndex("by_email_purpose", (q) =>
        q.eq("email", cleanEmail).eq("purpose", "verify_email")
      )
      .collect();
    const latest = [...candidates]
      .filter((r) => !r.usedAt)
      .sort((a, b) => b.createdAt - a.createdAt)[0];

    if (!latest || latest.expiresAt < now) {
      throw new ConvexError({
        code: "OTP_EXPIRED",
        message: "Kode verifikasi telah kedaluwarsa. Klik Kirim Ulang Kode.",
      });
    }

    if (latest.attempts >= OTP_MAX_ATTEMPTS) {
      await ctx.db.patch(latest._id, { usedAt: now });
      throw new ConvexError({
        code: "OTP_LOCKED",
        message: "Terlalu banyak percobaan salah. Minta kode verifikasi baru.",
      });
    }

    const expectedHash = await hashOtp(cleanEmail, "verify_email", cleanCode);
    if (!constantTimeEqual(expectedHash, latest.codeHash)) {
      const nextAttempts = latest.attempts + 1;
      await ctx.db.patch(latest._id, {
        attempts: nextAttempts,
        ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { usedAt: now } : {}),
      });
      throw new ConvexError({
        code: "INVALID_OTP",
        message: `Kode verifikasi salah. Sisa percobaan: ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)}.`,
      });
    }

    await ctx.db.patch(latest._id, { usedAt: now });
    await ctx.db.patch(userId, {
      emailVerified: true,
      requireEmailVerification: false,
      updatedAt: now,
    });

    return { verified: true };
  },
});

// ============================================================================
// PUBLIC ACTIONS & MUTATIONS — PASSWORD RESET VIA 6-DIGIT OTP
// ============================================================================

export const requestPasswordResetOtp = action({
  args: {
    email: v.string(),
  },
  returns: v.object({
    ok: v.boolean(),
    retryAfterSec: v.number(),
  }),
  handler: async (
    ctx,
    { email }
  ): Promise<{ ok: boolean; retryAfterSec: number }> => {
    const clean = cleanEmailStr(email);
    if (!isValidEmailFormat(clean)) {
      throw new ConvexError({
        code: "INVALID_EMAIL",
        message: "Format alamat email tidak valid.",
      });
    }

    const user = (await ctx.runQuery(internal.emailOtp.findUserByEmailInternal, {
      email: clean,
    })) as {
      userId: Id<"users">;
      email: string;
      name: string;
      isSuspended: boolean;
    } | null;

    // Anti-enumeration: return ok without revealing whether email exists
    if (!user || user.isSuspended) {
      return { ok: true, retryAfterSec: 60 };
    }

    const code = generateOtp6Digits();
    const codeHash = await hashOtp(clean, "reset_password", code);
    const created = (await ctx.runMutation(
      internal.emailOtp.createOtpRecordInternal,
      {
        email: clean,
        userId: user.userId,
        purpose: "reset_password",
        codeHash,
      }
    )) as { created: boolean; retryAfterSec: number };

    if (!created.created) {
      return { ok: false, retryAfterSec: created.retryAfterSec };
    }

    const html = renderPasswordResetEmailHtml({
      name: user.name,
      code,
      expiresMinutes: 15,
    });
    const text = `Kode reset password Road To Journal Anda: ${code} (berlaku 15 menit).`;

    await ctx.runAction(internal.emailSender.sendBrandedEmail, {
      to: clean,
      subject: `${code} — Reset Password Road To Journal`,
      html,
      text,
    });

    return { ok: true, retryAfterSec: 60 };
  },
});

export const completePasswordResetWithOtp = mutation({
  args: {
    email: v.string(),
    code: v.string(),
    newPassword: v.string(),
  },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, { email, code, newPassword }) => {
    const cleanEmail = cleanEmailStr(email);
    const cleanCode = code.trim().replace(/\s+/g, "");

    if (!isValidEmailFormat(cleanEmail)) {
      throw new ConvexError({
        code: "INVALID_EMAIL",
        message: "Format email tidak valid.",
      });
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new ConvexError({
        code: "INVALID_OTP",
        message: "Kode OTP harus terdiri dari 6 digit angka.",
      });
    }
    if (newPassword.length < MIN_PASSWORD_LEN || newPassword.length > 100) {
      throw new ConvexError({
        code: "INVALID_PASSWORD",
        message: "Password baru harus antara 8 hingga 100 karakter.",
      });
    }
    if (newPassword !== newPassword.trim()) {
      throw new ConvexError({
        code: "INVALID_PASSWORD",
        message: "Password tidak boleh diawali atau diakhiri spasi.",
      });
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", cleanEmail))
      .first();
    if (!user) {
      throw new ConvexError({
        code: "INVALID_OTP",
        message: "Kode reset tidak valid atau sudah kedaluwarsa.",
      });
    }

    const now = Date.now();
    const candidates = await ctx.db
      .query("emailOtps")
      .withIndex("by_email_purpose", (q) =>
        q.eq("email", cleanEmail).eq("purpose", "reset_password")
      )
      .collect();
    const latest = [...candidates]
      .filter((r) => !r.usedAt)
      .sort((a, b) => b.createdAt - a.createdAt)[0];

    if (!latest || latest.expiresAt < now) {
      throw new ConvexError({
        code: "OTP_EXPIRED",
        message: "Kode reset sudah kedaluwarsa. Minta kode baru.",
      });
    }
    if (latest.attempts >= OTP_MAX_ATTEMPTS) {
      await ctx.db.patch(latest._id, { usedAt: now });
      throw new ConvexError({
        code: "OTP_LOCKED",
        message: "Terlalu banyak percobaan salah. Minta kode reset baru.",
      });
    }

    const expectedHash = await hashOtp(cleanEmail, "reset_password", cleanCode);
    if (!constantTimeEqual(expectedHash, latest.codeHash)) {
      const nextAttempts = latest.attempts + 1;
      await ctx.db.patch(latest._id, {
        attempts: nextAttempts,
        ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { usedAt: now } : {}),
      });
      throw new ConvexError({
        code: "INVALID_OTP",
        message: `Kode reset salah. Sisa percobaan: ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)}.`,
      });
    }

    const setRes = await ctx.runMutation(
      components.authPassword.public._internal_dangerous_setPassword,
      {
        userId: user._id,
        password: newPassword,
        minimumLength: MIN_PASSWORD_LEN,
      }
    );
    if (!setRes.success) {
      throw new ConvexError({
        code: "WEAK_PASSWORD",
        message:
          "Password terlalu umum atau tidak memenuhi standar keamanan. Gunakan kombinasi yang lebih unik.",
      });
    }

    await ctx.db.patch(latest._id, { usedAt: now });
    // Also allows Google-origin accounts to now sign in via either Google or Email+Password
    await ctx.db.patch(user._id, {
      hasPassword: true,
      emailVerified: true,
      requireEmailVerification: false,
      updatedAt: now,
    });

    return { success: true };
  },
});
