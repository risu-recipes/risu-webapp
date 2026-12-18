import type { createAuthMiddleware } from "better-auth/api";
import type { Db } from "../../db/connection";
import type { Logger } from "../logging/logger";
import { APIError, getSessionFromCtx, isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { rateLimit } from "../../db/schema";
import { accountOf, clientIpOf } from "./authLog";

/**
 * Wrong passwords for one address within `windowSeconds` that lock its password checks for `windowSeconds`.
 * Always on, also with `auth.rate_limit.enabled` off: it protects accounts against guessing, not the server against load.
 */
export const passwordLockout = { maxFailures: 10, windowSeconds: 15 * 60 };

// Keyed by the address, not the account, so an address without an account locks the same way and the lock tells nothing
const keyOf = (email: string) => `risu:password-lock:${email.trim().toLowerCase()}`;

/**
 * The failures live in the shared `rate_limit` table: `lastRequest` is the start of the window, and moves to the
 * failure that reached the limit, so the lock lasts the full window from there.
 */
export function isPasswordLocked(db: Db, email: string, now = Date.now()): boolean {
  return passwordLockedFor(db, email, now) > 0;
}

/** Whole seconds until the lock of `email` ends; 0 when it is not locked */
export function passwordLockedFor(db: Db, email: string, now = Date.now()): number {
  const row = db.select().from(rateLimit).where(eq(rateLimit.key, keyOf(email))).get();
  const left = row && row.count >= passwordLockout.maxFailures ? row.lastRequest + passwordLockout.windowSeconds * 1000 - now : 0;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** Counts a wrong password; true when this one locked the address */
export function recordPasswordFailure(db: Db, email: string, now = Date.now()): boolean {
  const key = keyOf(email);
  return db.transaction((tx) => {
    const row = tx.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
    if (!row) {
      tx.insert(rateLimit).values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now }).run();
      return passwordLockout.maxFailures === 1;
    }
    if (now - row.lastRequest >= passwordLockout.windowSeconds * 1000) {
      tx.update(rateLimit).set({ count: 1, lastRequest: now }).where(eq(rateLimit.id, row.id)).run();
      return false;
    }
    const count = row.count + 1;
    tx.update(rateLimit)
      .set({ count, ...(count === passwordLockout.maxFailures ? { lastRequest: now } : {}) })
      .where(eq(rateLimit.id, row.id))
      .run();
    return count === passwordLockout.maxFailures;
  });
}

export function clearPasswordFailures(db: Db, email: string): void {
  db.delete(rateLimit).where(eq(rateLimit.key, keyOf(email))).run();
}

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const signInPath = "/sign-in/email";
const changePasswordPath = "/change-password";

async function checkedEmail(ctx: HookContext): Promise<string | undefined> {
  if (ctx.path === signInPath) {
    return typeof ctx.body?.email === "string" ? ctx.body.email : undefined;
  }
  if (ctx.path === changePasswordPath) {
    return (ctx.context.session ?? (await getSessionFromCtx(ctx)))?.user.email;
  }
  return undefined;
}

/** Before hook: refuses the password check of a locked address, even with the right password */
export async function refuseLockedPassword(db: Db, log: Logger, ctx: HookContext): Promise<void> {
  const email = await checkedEmail(ctx);
  const retryAfter = email ? passwordLockedFor(db, email) : 0;
  if (retryAfter > 0) {
    log.warn("auth", "Password check refused: too many wrong passwords", { ...accountOf(db, email), retryAfter, ip: clientIpOf(ctx) });
    throw new APIError("TOO_MANY_REQUESTS", { message: "Too many wrong passwords. Try again later.", code: "PASSWORD_LOCKED", retryAfter }, { "Retry-After": String(retryAfter) });
  }
}

/** After hook: counts a wrong password, and forgets the count after the right one */
export async function countPasswordCheck(db: Db, log: Logger, ctx: HookContext): Promise<void> {
  const email = await checkedEmail(ctx);
  if (!email) {
    return;
  }
  const returned = ctx.context.returned;
  if (!isAPIError(returned)) {
    clearPasswordFailures(db, email);
    return;
  }
  const wrong = ctx.path === signInPath ? returned.statusCode === 401 : returned.body?.code === "INVALID_PASSWORD";
  if (wrong && recordPasswordFailure(db, email)) {
    log.warn("auth", "Password checks locked after too many wrong passwords", {
      ...accountOf(db, email),
      failures: passwordLockout.maxFailures,
      lockedMinutes: passwordLockout.windowSeconds / 60,
      ip: clientIpOf(ctx),
    });
  }
}
