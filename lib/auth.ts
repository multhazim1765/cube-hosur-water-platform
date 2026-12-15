import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { pool } from "../db";
import { mailConfigured, sendMail } from "./mail";

/** Canonical public URL of the app, used in emailed links and for secure cookies. */
export const appUrl = (process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
export const httpsOnly = appUrl.startsWith("https://");

/**
 * Accounts can only be created inside this scope, which the invitation endpoint
 * (and nothing else) enters after it has claimed a valid, single-use invitation.
 */
// Kept on globalThis: Next.js bundles routes separately, and the cached auth instance
// must see the same store that the invitation route enters.
const globalScope = globalThis as typeof globalThis & { cubeInvitationScope?: AsyncLocalStorage<{ email: string }> };
export const invitationScope = globalScope.cubeInvitationScope ??= new AsyncLocalStorage<{ email: string }>();

function trustedOrigins() {
  const origins = new Set([appUrl, ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean)]);
  const url = new URL(appUrl);
  if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    for (const host of ["127.0.0.1", "localhost", "[::1]"]) origins.add(`${url.protocol}//${host}${url.port ? ":" + url.port : ""}`);
  }
  return [...origins];
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Set BETTER_AUTH_SECRET (at least 32 random characters) in the server environment.");
  }
  return betterAuth({
    appName: "CUBE Hosur Water Management",
    baseURL: appUrl,
    secret,
    database: pool(),
    trustedOrigins: trustedOrigins(),
    user: { modelName: "auth_user" },
    account: { modelName: "auth_account" },
    verification: { modelName: "auth_verification" },
    session: {
      modelName: "auth_session",
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // No cookie cache: every request is checked against MySQL so sign-out and revocation apply at once.
      cookieCache: { enabled: false },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, token }) {
        const link = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
        if (!mailConfigured()) {
          if (!httpsOnly) console.info(`[auth] Email is not configured. Password reset link for ${user.email}: ${link}`);
          else console.error("[auth] Password reset requested but SMTP is not configured.");
          return;
        }
        await sendMail(user.email, "Reset your CUBE Hosur Water password",
          `A password reset was requested for your CUBE Hosur Water Management account.\n\nOpen this link within 1 hour to choose a new password:\n${link}\n\nIf you did not request this, you can ignore this email.`);
      },
    },
    databaseHooks: {
      user: {
        create: {
          async before(user) {
            const scope = invitationScope.getStore();
            if (!scope || scope.email !== user.email.toLowerCase()) {
              throw new APIError("FORBIDDEN", { message: "Access is by invitation only." });
            }
            // The invitation link proves the address, so the account starts verified.
            return { data: { ...user, email: user.email.toLowerCase(), emailVerified: true } };
          },
        },
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/request-password-reset": { window: 300, max: 5 },
        "/reset-password": { window: 300, max: 10 },
      },
    },
    advanced: {
      cookiePrefix: "cube",
      useSecureCookies: httpsOnly,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: httpsOnly },
    },
    telemetry: { enabled: false },
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalAuth = globalThis as typeof globalThis & { cubeAuth?: Auth };

/** Lazily created so that builds and tests do not need auth secrets. */
export function getAuth(): Auth {
  return globalAuth.cubeAuth ??= createAuth();
}
