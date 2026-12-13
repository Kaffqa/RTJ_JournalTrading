import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUserDoc } from "./lib/authGuard";
import { enforceRateLimit } from "./lib/rateLimit";

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const user = await requireUserDoc(ctx);
    await enforceRateLimit(ctx, {
      key: `upload:${String(user._id)}`,
      maxRequests: 60,
      windowMs: 5 * 60_000,
      errorMessage:
        "Terlalu banyak unggahan file dalam 5 menit. Tunggu sebentar sebelum mengunggah lagi.",
    });
    return await ctx.storage.generateUploadUrl();
  },
});

export const finalizeUpload = mutation({
  args: {
    storageId: v.id("_storage"),
  },
  returns: v.object({
    storageId: v.id("_storage"),
    url: v.string(),
  }),
  handler: async (ctx, { storageId }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const meta = await ctx.db.system.get(storageId);
    if (!meta) {
      throw new ConvexError({
        code: "UPLOAD_NOT_FOUND",
        message: "Uploaded file could not be found in storage.",
      });
    }
    const normalizedMime = (meta.contentType || "")
      .toLowerCase()
      .split(";")[0]
      .trim();
    if (!ALLOWED_IMAGE_CONTENT_TYPES.has(normalizedMime)) {
      await ctx.storage.delete(storageId).catch(() => {});
      throw new ConvexError({
        code: "INVALID_FILE_TYPE",
        message: "Hanya file gambar (JPEG, PNG, WebP, GIF) yang diperbolehkan.",
      });
    }
    if (meta.size > 8 * 1024 * 1024) {
      await ctx.storage.delete(storageId);
      throw new ConvexError({
        code: "FILE_TOO_LARGE",
        message: "Image exceeds 8 MB upload limit.",
      });
    }
    const url = await ctx.storage.getUrl(storageId);
    if (!url) {
      throw new ConvexError({
        code: "UPLOAD_URL_MISSING",
        message: "Could not resolve uploaded file URL.",
      });
    }
    const existingRecord = await ctx.db
      .query("userFiles")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
    if (existingRecord && existingRecord.userId !== userId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "You do not have permission to access this file.",
      });
    }
    if (!existingRecord) {
      await ctx.db.insert("userFiles", {
        userId,
        storageId,
        createdAt: Date.now(),
      });
      const user = await ctx.db.get(userId);
      if (user) {
        await ctx.db.patch(userId, { fileCount: (user.fileCount ?? 0) + 1 });
      }
    }
    return { storageId, url };
  },
});

export const deleteStorageFile = mutation({
  args: {
    storageId: v.id("_storage"),
  },
  returns: v.null(),
  handler: async (ctx, { storageId }) => {
    const userId = (await requireUserDoc(ctx))._id;
    const ownershipRecord = await ctx.db
      .query("userFiles")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();

    if (!ownershipRecord || ownershipRecord.userId !== userId) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "You do not have permission to delete this file.",
      });
    }

    await ctx.db.delete(ownershipRecord._id);
    const user = await ctx.db.get(userId);
    if (user) {
      await ctx.db.patch(userId, {
        fileCount: Math.max(0, (user.fileCount ?? 1) - 1),
      });
    }
    await ctx.storage.delete(storageId).catch(() => {
      // Ignore missing files
    });
    return null;
  },
});
