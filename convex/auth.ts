import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { components, internal } from "./_generated/api";
import { setupEmailPassword } from "./lib/emailPasswordMethod";

function readEnv(key: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[key] || "";
}

function parseAllowedOrigins(): string[] {
  const siteUrl = readEnv("SITE_URL").trim();
  const isLocalSite =
    !siteUrl ||
    siteUrl.includes("localhost") ||
    siteUrl.includes("127.0.0.1");

  const defaults = isLocalSite
    ? [
        "http://localhost:5842",
        "http://127.0.0.1:5842",
        "http://localhost:4842",
      ]
    : [];
  const extras = [
    siteUrl,
    ...readEnv("ALLOWED_REDIRECT_ORIGINS").split(","),
  ];

  const validOrigins = new Set<string>(defaults);
  for (const raw of extras) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        validOrigins.add(parsed.origin);
      }
    } catch {
      // Ignore invalid origin strings in env
    }
  }
  return Array.from(validOrigins);
}

const auth = setupConvexAuth({ component: components.auth });

export const { signOut, refreshSession, isAuthenticated } = auth;

export const {
  signUpWithEmailPassword,
  signInWithEmailPassword,
  changePassword,
} = setupEmailPassword(auth, {
  passwordComponent: components.authPassword,
}).attachUserCallbacks({
  createUser: internal.userLifecycle.createUserEmailPassword,
  onSignIn: internal.userLifecycle.onUserSignIn,
});

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(
  auth,
  {
    component: components.authGoogle,
    allowedRedirectOrigins: parseAllowedOrigins(),
  }
).attachUserCallbacks({
  createUser: internal.userLifecycle.createUserGoogle,
  onSignIn: internal.userLifecycle.onUserSignIn,
});
