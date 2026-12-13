"use node";

import nodemailer from "nodemailer";
import { ConvexError, v } from "convex/values";
import { internalAction } from "./_generated/server";

export const sendBrandedEmail = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    html: v.string(),
    text: v.string(),
  },
  returns: v.object({
    sent: v.boolean(),
    messageId: v.string(),
  }),
  handler: async (_ctx, args) => {
    const user = (process.env.GMAIL_USER || "").trim();
    const pass = (process.env.GMAIL_APP_PASSWORD || "").trim();

    if (!user || !pass) {
      throw new ConvexError({
        code: "EMAIL_NOT_CONFIGURED",
        message:
          "Pengiriman email otomatis belum aktif (GMAIL_USER / GMAIL_APP_PASSWORD belum dipasang di Convex).",
      });
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
    });

    try {
      const info = await transporter.sendMail({
        from: `"Road To Journal" <${user}>`,
        to: args.to,
        subject: args.subject,
        text: args.text,
        html: args.html,
      });

      return {
        sent: true,
        messageId: String(info.messageId || ""),
      };
    } catch (err) {
      throw new ConvexError({
        code: "EMAIL_SEND_FAILED",
        message:
          err instanceof Error
            ? `Gagal mengirim email OTP via Gmail: ${err.message}`
            : "Gagal mengirim email OTP via Gmail.",
      });
    }
  },
});

export const sendTransactionalEmailSafe = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    html: v.string(),
    text: v.string(),
  },
  returns: v.object({
    sent: v.boolean(),
    messageId: v.string(),
    error: v.optional(v.string()),
  }),
  handler: async (_ctx, args) => {
    const user = (process.env.GMAIL_USER || "").trim();
    const pass = (process.env.GMAIL_APP_PASSWORD || "").trim();

    if (!user || !pass) {
      return {
        sent: false,
        messageId: "",
        error: "EMAIL_NOT_CONFIGURED",
      };
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
    });

    try {
      const info = await transporter.sendMail({
        from: `"Road To Journal" <${user}>`,
        to: args.to,
        subject: args.subject,
        text: args.text,
        html: args.html,
      });

      return {
        sent: true,
        messageId: String(info.messageId || ""),
      };
    } catch (err) {
      return {
        sent: false,
        messageId: "",
        error: err instanceof Error ? err.message : "EMAIL_SEND_FAILED",
      };
    }
  },
});
