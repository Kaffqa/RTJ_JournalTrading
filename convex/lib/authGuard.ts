import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { GenericQueryCtx, GenericMutationCtx } from "convex/server";
import type { DataModel, Doc, Id } from "../_generated/dataModel";

export async function requireUserId(
  ctx: Pick<GenericQueryCtx<DataModel>, "auth" | "runQuery">
): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw new ConvexError({ code: "UNAUTHORIZED", message: "Sign in required." });
  }
  return userId;
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  const raw = process.env.SUPER_ADMIN_EMAILS || "";
  if (!raw.trim()) return false;
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(clean);
}

export async function requireUserDoc(
  ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>
): Promise<Doc<"users">> {
  const userId = await requireUserId(ctx);
  const user = await ctx.db.get(userId);
  if (!user) {
    throw new ConvexError({ code: "USER_NOT_FOUND", message: "User record missing." });
  }
  assertNotSuspended(user);
  return user;
}

export function assertNotSuspended(user: Doc<"users">): void {
  if (user.isSuspended) {
    throw new ConvexError({
      code: "ACCOUNT_SUSPENDED",
      message: user.suspendReason
        ? `Akun Anda ditangguhkan: ${user.suspendReason}`
        : "Akun Anda sedang ditangguhkan oleh administrator.",
    });
  }
}

export async function requireSuperAdmin(
  ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>
): Promise<Doc<"users">> {
  const user = await requireUserDoc(ctx);
  if (user.isSuspended) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Akun admin sedang ditangguhkan.",
    });
  }
  const isAdmin =
    user.role === "SUPER_ADMIN" || isBootstrapAdminEmail(user.email);
  if (!isAdmin) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Akses khusus Super Admin.",
    });
  }
  return user;
}

export async function writeAdminAuditLog(
  ctx: GenericMutationCtx<DataModel>,
  admin: Doc<"users">,
  entry: {
    action: string;
    targetType: string;
    targetId?: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await ctx.db.insert("adminAuditLogs", {
    adminId: admin._id,
    adminEmail: admin.email || admin.username || String(admin._id),
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    summary: entry.summary.slice(0, 400),
    metadataJson: entry.metadata ? JSON.stringify(entry.metadata).slice(0, 2000) : undefined,
    createdAt: Date.now(),
  });
}

export async function requireOwnedAccount(
  ctx: Pick<GenericQueryCtx<DataModel>, "db">,
  userId: Id<"users">,
  accountName: string
): Promise<Doc<"tradingAccounts">> {
  const acc = await ctx.db
    .query("tradingAccounts")
    .withIndex("by_user_name", (q) => q.eq("userId", userId).eq("name", accountName))
    .first();
  if (!acc || acc.userId !== userId) {
    throw new ConvexError({
      code: "ACCOUNT_NOT_FOUND",
      message: `Trading account "${accountName}" not found.`,
    });
  }
  return acc;
}

export async function deleteStorageIds(
  ctx: Pick<GenericMutationCtx<DataModel>, "storage" | "db">,
  ids: (Id<"_storage"> | undefined)[]
): Promise<void> {
  const unique = Array.from(new Set(ids.filter((id): id is Id<"_storage"> => Boolean(id))));
  const decrementByUser = new Map<Id<"users">, number>();
  await Promise.all(
    unique.map(async (id) => {
      const ownershipRecords = await ctx.db
        .query("userFiles")
        .withIndex("by_storage", (q) => q.eq("storageId", id))
        .collect();
      for (const doc of ownershipRecords) {
        decrementByUser.set(doc.userId, (decrementByUser.get(doc.userId) ?? 0) + 1);
      }
      await Promise.all(ownershipRecords.map((doc) => ctx.db.delete(doc._id)));
      await ctx.storage.delete(id).catch(() => {
        // Ignore already-deleted blobs
      });
    })
  );
  for (const [uid, dec] of decrementByUser.entries()) {
    const owner = await ctx.db.get(uid);
    if (owner) {
      await ctx.db.patch(uid, {
        fileCount: Math.max(0, (owner.fileCount ?? dec) - dec),
      });
    }
  }
}
