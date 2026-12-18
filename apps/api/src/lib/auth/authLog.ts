import type { createAuthMiddleware } from "better-auth/api";
import type { Db } from "../../db/connection";
import type { Logger } from "../logging/logger";
import { isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { user } from "../../db/schema";
import { clientIpHeader } from "../http/clientIpHeader";

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/** Who an email address belongs to, as an id and a username: the address itself is never logged */
export function accountOf(db: Db, email: unknown): { userId?: string; username?: string } {
  if (typeof email !== "string" || !email) {
    return {};
  }
  const row = db.select({ id: user.id, username: user.username }).from(user).where(eq(user.email, email.trim().toLowerCase())).get();
  return row ? { userId: row.id, username: row.username } : {};
}

/** The client address our own handler resolved (lib/auth/authHandler.ts) */
export function clientIpOf(ctx: HookContext): string | undefined {
  return (ctx.request?.headers ?? ctx.headers)?.get(clientIpHeader) ?? undefined;
}

function sessionUser(ctx: HookContext): { userId: string; username?: string; twoFactorEnabled: boolean } | undefined {
  const session = ctx.context.newSession;
  if (!session) {
    return undefined;
  }
  const signedIn = session.user as { id: string; username?: string | null; twoFactorEnabled?: boolean | null };
  return { userId: signedIn.id, username: signedIn.username ?? undefined, twoFactorEnabled: Boolean(signedIn.twoFactorEnabled) };
}

function methodOf(path: string, params: Record<string, string> | undefined): { method: string; provider?: string } | undefined {
  if (path === "/sign-in/email") {
    return { method: "password" };
  }
  if (path.startsWith("/two-factor/verify-")) {
    return { method: "two_factor" };
  }
  if (path.startsWith("/oauth2/callback/") || path.startsWith("/callback/")) {
    return { method: "oidc", provider: params?.providerId ?? params?.id };
  }
  return undefined;
}

/**
 * After hook: logs sign-ins, failed sign-ins, sign-ups and password and two-factor changes with the user's id and
 * username and the client address. Passwords, codes, tokens and email addresses are never part of an entry.
 */
export async function logAuthOutcome(log: Logger, db: Db, ctx: HookContext): Promise<void> {
  const returned = ctx.context.returned;
  const ip = clientIpOf(ctx);
  const signedIn = sessionUser(ctx);
  const method = methodOf(ctx.path, ctx.params as Record<string, string> | undefined);

  if (isAPIError(returned)) {
    const code = typeof returned.body?.code === "string" ? returned.body.code : undefined;
    if (ctx.path === "/sign-in/email") {
      const who = accountOf(db, ctx.body?.email);
      if (code === "BANNED_USER") {
        log.info("auth", "Sign-in refused: the account is suspended", { ...who, ip });
      } else if (returned.statusCode === 401) {
        log.warn("auth", "Sign-in failed: wrong email or password", { ...who, knownAccount: Boolean(who.userId), ip });
      } else if (code !== "PASSWORD_LOCKED") {
        log.info("auth", "Sign-in refused", { ...who, status: returned.statusCode, code, ip });
      }
    } else if (method?.method === "two_factor") {
      log.warn("auth", "Second sign-in step failed: wrong code", { status: returned.statusCode, code, ip });
    } else if (method?.method === "oidc") {
      log.warn("auth", "Sign-in through a provider failed", { provider: method.provider, code, ip });
    } else if (ctx.path === "/change-password" && code === "INVALID_PASSWORD") {
      log.warn("auth", "Changing the password failed: wrong current password", { userId: ctx.context.session?.user.id, ip });
    }
    return;
  }

  if (ctx.path === "/sign-up/email" && signedIn) {
    log.info("auth", "Signed up", { userId: signedIn.userId, username: signedIn.username, ip });
    return;
  }
  if (method && signedIn) {
    // Better Auth makes the session before its two-factor hook takes it back and asks for a code
    if (method.method === "password" && signedIn.twoFactorEnabled) {
      log.info("auth", "Password accepted, waiting for the second step", { userId: signedIn.userId, username: signedIn.username, ip });
      return;
    }
    log.info("auth", "Signed in", { userId: signedIn.userId, username: signedIn.username, ...method, ip });
    return;
  }
  const userId = ctx.context.session?.user.id;
  if (ctx.path === "/change-password") {
    log.info("auth", "Password changed", { userId, ip });
  } else if (ctx.path === "/reset-password") {
    log.info("auth", "Password reset with a reset link", { ip });
  } else if (ctx.path === "/two-factor/enable") {
    log.info("auth", "Two-factor authentication set up", { userId, ip });
  } else if (ctx.path === "/two-factor/disable") {
    log.info("auth", "Two-factor authentication turned off", { userId, ip });
  } else if (ctx.path === "/sign-out") {
    log.debug("auth", "Signed out", { ip });
  }
}
