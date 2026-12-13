import { ConvexError, v } from "convex/values";
import type {
  FunctionReference_future,
  GenericDataModel,
  GenericMutationCtx,
  RegisteredMutation,
} from "convex/server";
import type { AuthCore } from "@convex-dev/auth/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { TokenBundle } from "@convex-dev/auth";
import type { ComponentApi as PasswordComponentApi } from "@convex-dev/auth/components/password/_generated/component.js";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import { normalizeEmail, sanitizeUsernameBase } from "./defaults";

const METHOD_NAME = "emailPassword";
const MIN_PASSWORD_LEN = 8;
const MAX_PASSWORD_LEN = 100;

export interface EmailPasswordProfile {
  email: string;
  name: string;
  username?: string;
}

export type EmailPasswordUserCallbacks = {
  createUser: FunctionReference_future<
    "mutation",
    "internal",
    {
      method: {
        name: typeof METHOD_NAME;
        profile: EmailPasswordProfile;
      };
    },
    Id<"users">
  >;
  onSignIn?: FunctionReference_future<
    "mutation",
    "internal",
    {
      method: {
        name: typeof METHOD_NAME;
        profile: EmailPasswordProfile;
      };
      userId: Id<"users">;
    },
    null
  >;
};

type AuthHelpers = {
  completeSignUp(args: {
    profile: EmailPasswordProfile;
    authenticatedBy: object;
  }): Promise<TokenBundle>;
  completeSignIn(args: {
    userId: string;
    profile: EmailPasswordProfile;
    authenticatedBy: object;
  }): Promise<TokenBundle>;
  revokeOtherSessions(): Promise<number>;
};

type EmailPasswordUserError =
  | { error: "INVALID_EMAIL" }
  | { error: "NAME_REQUIRED" }
  | { error: "USERNAME_TOO_SHORT"; minimumLength: number }
  | { error: "USERNAME_TAKEN" }
  | { error: "EMAIL_TAKEN" }
  | { error: "PASSWORD_TOO_SHORT"; minimumLength: number }
  | { error: "PASSWORD_TOO_LONG"; maximumLength: number }
  | { error: "PASSWORD_HAS_SURROUNDING_WHITESPACE" }
  | { error: "PASSWORD_TOO_COMMON" }
  | { error: "USER_NOT_FOUND" }
  | { error: "GOOGLE_ONLY_ACCOUNT" }
  | { error: "INVALID_CREDENTIALS" }
  | { error: "RATE_LIMITED"; retryAfterMs: number };

export type EmailPasswordAuthResult =
  | { status: "complete"; tokens: TokenBundle }
  | { status: "error"; userError: EmailPasswordUserError };

type ChangePasswordResult =
  | { success: true }
  | {
      success: false;
      userError:
        | { error: "NOT_LOGGED_IN" }
        | { error: "INVALID_CREDENTIALS" }
        | { error: "RATE_LIMITED"; retryAfterMs: number }
        | { error: "PASSWORD_TOO_SHORT"; minimumLength: number }
        | { error: "PASSWORD_TOO_LONG"; maximumLength: number }
        | { error: "PASSWORD_HAS_SURROUNDING_WHITESPACE" }
        | { error: "PASSWORD_TOO_COMMON" };
    };

type AuthCoreWithBind<UsersTable extends string> = AuthCore<UsersTable> & {
  bindMethod: (
    opts: { name: typeof METHOD_NAME } & EmailPasswordUserCallbacks
  ) => {
    authMutation: <Args extends Record<string, unknown>, Ret>(fn: {
      args: any;
      returns?: any;
      handler: (
        ctx: GenericMutationCtx<DataModel> & { convexAuth: AuthHelpers },
        args: Args
      ) => Promise<Ret>;
    }) => RegisteredMutation<"public", any, Promise<Ret>>;
  };
};

const vTokenBundle = v.object({
  accessToken: v.string(),
  refreshToken: v.string(),
  refreshTokenExpiresAt: v.number(),
  userId: v.string(),
});

const vEmailPasswordUserError = v.union(
  v.object({ error: v.literal("INVALID_EMAIL") }),
  v.object({ error: v.literal("NAME_REQUIRED") }),
  v.object({ error: v.literal("USERNAME_TOO_SHORT"), minimumLength: v.number() }),
  v.object({ error: v.literal("USERNAME_TAKEN") }),
  v.object({ error: v.literal("EMAIL_TAKEN") }),
  v.object({ error: v.literal("PASSWORD_TOO_SHORT"), minimumLength: v.number() }),
  v.object({ error: v.literal("PASSWORD_TOO_LONG"), maximumLength: v.number() }),
  v.object({ error: v.literal("PASSWORD_HAS_SURROUNDING_WHITESPACE") }),
  v.object({ error: v.literal("PASSWORD_TOO_COMMON") }),
  v.object({ error: v.literal("USER_NOT_FOUND") }),
  v.object({ error: v.literal("GOOGLE_ONLY_ACCOUNT") }),
  v.object({ error: v.literal("INVALID_CREDENTIALS") }),
  v.object({ error: v.literal("RATE_LIMITED"), retryAfterMs: v.number() })
);

const vAuthEnvelope = v.union(
  v.object({
    status: v.literal("complete"),
    tokens: vTokenBundle,
  }),
  v.object({
    status: v.literal("error"),
    userError: vEmailPasswordUserError,
  })
);

function checkPasswordFormat(password: string) {
  const len = [...password].length;
  if (len < MIN_PASSWORD_LEN) {
    return { error: "PASSWORD_TOO_SHORT" as const, minimumLength: MIN_PASSWORD_LEN };
  }
  if (len > MAX_PASSWORD_LEN) {
    return { error: "PASSWORD_TOO_LONG" as const, maximumLength: MAX_PASSWORD_LEN };
  }
  if (/^\s|\s$/u.test(password)) {
    return { error: "PASSWORD_HAS_SURROUNDING_WHITESPACE" as const };
  }
  return null;
}

export function setupEmailPassword(
  core: AuthCore<"users">,
  options: { passwordComponent: PasswordComponentApi }
) {
  const { passwordComponent } = options;

  return {
    attachUserCallbacks(callbacks: EmailPasswordUserCallbacks) {
      const internalCore = core as unknown as AuthCoreWithBind<"users">;
      const { authMutation } = internalCore.bindMethod({
        name: METHOD_NAME,
        createUser: callbacks.createUser,
        onSignIn: callbacks.onSignIn,
      });

      const signUpWithEmailPassword = authMutation<
        { name: string; username: string; email: string; password: string },
        EmailPasswordAuthResult
      >({
        args: {
          name: v.string(),
          username: v.string(),
          email: v.string(),
          password: v.string(),
        },
        returns: vAuthEnvelope,
        handler: async (
          ctx,
          args
        ): Promise<EmailPasswordAuthResult> => {
          const cleanName = args.name.trim();
          if (!cleanName) {
            return { status: "error", userError: { error: "NAME_REQUIRED" } };
          }
          const cleanEmail = normalizeEmail(args.email);
          if (!cleanEmail) {
            return { status: "error", userError: { error: "INVALID_EMAIL" } };
          }
          const cleanUser = args.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
          if (cleanUser.length < 3) {
            return {
              status: "error",
              userError: { error: "USERNAME_TOO_SHORT", minimumLength: 3 },
            };
          }
          const pwFmtError = checkPasswordFormat(args.password);
          if (pwFmtError) {
            return { status: "error", userError: pwFmtError };
          }

          const db = ctx.db as GenericMutationCtx<DataModel>["db"];
          const emailTaken = await db
            .query("users")
            .withIndex("by_email", (q) => q.eq("email", cleanEmail))
            .first();
          if (emailTaken) {
            return { status: "error", userError: { error: "EMAIL_TAKEN" } };
          }

          const normalizedUsername = sanitizeUsernameBase(cleanUser);
          const userTaken = await db
            .query("users")
            .withIndex("by_username", (q) => q.eq("username", normalizedUsername))
            .first();
          if (userTaken) {
            return { status: "error", userError: { error: "USERNAME_TAKEN" } };
          }

          const tokens = await ctx.convexAuth.completeSignUp({
            profile: {
              email: cleanEmail,
              name: cleanName,
              username: normalizedUsername,
            },
            authenticatedBy: passwordComponent,
          });

          const setRes = await ctx.runMutation(
            passwordComponent.public._internal_dangerous_setPassword,
            {
              userId: tokens.userId,
              password: args.password,
              minimumLength: MIN_PASSWORD_LEN,
            }
          );

          if (!setRes.success) {
            throw new ConvexError(setRes.userError);
          }

          return { status: "complete", tokens };
        },
      });

      const signInWithEmailPassword = authMutation<
        { email: string; password: string },
        EmailPasswordAuthResult
      >({
        args: {
          email: v.string(),
          password: v.string(),
        },
        returns: vAuthEnvelope,
        handler: async (ctx, args): Promise<EmailPasswordAuthResult> => {
          const cleanEmail = normalizeEmail(args.email);
          if (!cleanEmail) {
            return { status: "error", userError: { error: "INVALID_EMAIL" } };
          }

          const db = ctx.db as GenericMutationCtx<DataModel>["db"];
          const user = await db
            .query("users")
            .withIndex("by_email", (q) => q.eq("email", cleanEmail))
            .first();
          if (!user) {
            return { status: "error", userError: { error: "USER_NOT_FOUND" } };
          }
          if (!user.hasPassword) {
            return { status: "error", userError: { error: "GOOGLE_ONLY_ACCOUNT" } };
          }

          const verifyRes = await ctx.runMutation(passwordComponent.public.verifyPassword, {
            userId: user._id,
            password: args.password,
          });

          if (!verifyRes.success) {
            return { status: "error", userError: verifyRes.userError };
          }

          const tokens = await ctx.convexAuth.completeSignIn({
            userId: user._id,
            profile: {
              email: cleanEmail,
              name: user.name || cleanEmail.split("@")[0],
              username: user.username,
            },
            authenticatedBy: passwordComponent,
          });

          return { status: "complete", tokens };
        },
      });

      const changePassword = authMutation<
        { currentPassword: string; newPassword: string; signOutOtherSessions?: boolean },
        ChangePasswordResult
      >({
        args: {
          currentPassword: v.string(),
          newPassword: v.string(),
          signOutOtherSessions: v.optional(v.boolean()),
        },
        returns: v.union(
          v.object({ success: v.literal(true) }),
          v.object({
            success: v.literal(false),
            userError: v.union(
              v.object({ error: v.literal("NOT_LOGGED_IN") }),
              v.object({ error: v.literal("INVALID_CREDENTIALS") }),
              v.object({ error: v.literal("RATE_LIMITED"), retryAfterMs: v.number() }),
              v.object({ error: v.literal("PASSWORD_TOO_SHORT"), minimumLength: v.number() }),
              v.object({ error: v.literal("PASSWORD_TOO_LONG"), maximumLength: v.number() }),
              v.object({ error: v.literal("PASSWORD_HAS_SURROUNDING_WHITESPACE") }),
              v.object({ error: v.literal("PASSWORD_TOO_COMMON") })
            ),
          })
        ),
        handler: async (ctx, args): Promise<ChangePasswordResult> => {
          const userId = await getAuthUserId(ctx as unknown as GenericMutationCtx<GenericDataModel>);
          if (!userId) {
            return { success: false, userError: { error: "NOT_LOGGED_IN" } };
          }
          const fmtErr = checkPasswordFormat(args.newPassword);
          if (fmtErr) {
            return { success: false, userError: fmtErr };
          }

          const db = ctx.db as GenericMutationCtx<DataModel>["db"];
          const user = (await db.get(userId as Id<"users">)) as Doc<"users"> | null;
          if (user && user.hasPassword) {
            const verifyRes = await ctx.runMutation(passwordComponent.public.verifyPassword, {
              userId,
              password: args.currentPassword,
            });
            if (!verifyRes.success) {
              if (verifyRes.userError.error === "RATE_LIMITED") {
                return { success: false, userError: verifyRes.userError };
              }
              return { success: false, userError: { error: "INVALID_CREDENTIALS" } };
            }
          }

          const setRes = await ctx.runMutation(
            passwordComponent.public._internal_dangerous_setPassword,
            {
              userId,
              password: args.newPassword,
              minimumLength: MIN_PASSWORD_LEN,
            }
          );
          if (!setRes.success) {
            return { success: false, userError: setRes.userError };
          }

          if (user && !user.hasPassword) {
            await db.patch(user._id, { hasPassword: true, updatedAt: Date.now() });
          }

          if (args.signOutOtherSessions) {
            await ctx.convexAuth.revokeOtherSessions();
          }
          return { success: true };
        },
      });

      return {
        signUpWithEmailPassword,
        signInWithEmailPassword,
        changePassword,
      };
    },
  };
}
