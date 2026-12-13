/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as billing from "../billing.js";
import type * as brokerSync from "../brokerSync.js";
import type * as crons from "../crons.js";
import type * as emailOtp from "../emailOtp.js";
import type * as emailSender from "../emailSender.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as journalExtras from "../journalExtras.js";
import type * as lib_authGuard from "../lib/authGuard.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_defaults from "../lib/defaults.js";
import type * as lib_emailPasswordMethod from "../lib/emailPasswordMethod.js";
import type * as lib_emailTemplates from "../lib/emailTemplates.js";
import type * as lib_planGuard from "../lib/planGuard.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as migration from "../migration.js";
import type * as support from "../support.js";
import type * as trades from "../trades.js";
import type * as userLifecycle from "../userLifecycle.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  admin: typeof admin;
  auth: typeof auth;
  billing: typeof billing;
  brokerSync: typeof brokerSync;
  crons: typeof crons;
  emailOtp: typeof emailOtp;
  emailSender: typeof emailSender;
  files: typeof files;
  http: typeof http;
  journalExtras: typeof journalExtras;
  "lib/authGuard": typeof lib_authGuard;
  "lib/crypto": typeof lib_crypto;
  "lib/defaults": typeof lib_defaults;
  "lib/emailPasswordMethod": typeof lib_emailPasswordMethod;
  "lib/emailTemplates": typeof lib_emailTemplates;
  "lib/planGuard": typeof lib_planGuard;
  "lib/rateLimit": typeof lib_rateLimit;
  migration: typeof migration;
  support: typeof support;
  trades: typeof trades;
  userLifecycle: typeof userLifecycle;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
};
