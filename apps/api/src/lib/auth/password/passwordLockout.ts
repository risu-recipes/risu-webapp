import type { Db, Reader } from "../../../db/connection";
import type { Logger } from "../../logging/logger";
import type { HookContext } from "../types";
import { APIError, getSessionFromCtx, isAPIError } from "better-auth/api";
import { and, eq, gt, sql } from "drizzle-orm";
import { rateLimit } from "../../../db/schema";
import { accountOf, clientIpOf } from "../authLog";

/**
 * Wrong passwords for one address within `windowSeconds` that lock its password checks for `windowSeconds`.
 * Always on, also with `auth.rate_limit.enabled` off: it protects accounts against guessing, not the server against load.
 */
export const passwordLockout = { maxFailures: 10, windowSeconds: 15 * 60 };

// Keyed by the address, not the account, so an address without an account locks the same way and the lock tells nothing
const keyOf = (email: string) => `risu:password-lock:${email.trim().toLowerCase()}`;

const windowMs = passwordLockout.windowSeconds * 1000;
/** A start in the future is from a clock that was wrong, and would lock the address until then */
const isInWindow = (start: number, now: number) => start <= now && now - start < windowMs;

/** Whole seconds until the lock of `email` ends; 0 when it is not locked */
export function passwordLockedFor(db: Reader, email: string, now = Date.now()): number {
  const row = db.select().from(rateLimit).where(eq(rateLimit.key, keyOf(email))).get();
  return row && row.count >= passwordLockout.maxFailures && isInWindow(row.lastRequest, now) ? Math.ceil((row.lastRequest + windowMs - now) / 1000) : 0;
}

export interface PasswordAttempt {
  /** Seconds to wait while the address is locked: the password must not be checked then. 0 when it may be */
  retryAfter: number;
  /** This one reached the limit: unless the password is right, the address is locked now */
  isLast: boolean;
}

/**
 * Takes one of the tries of an address, before its password is checked: counting afterwards would let any number of
 * guesses through that arrive together. The right password gives all tries back (`clearPasswordFailures`).
 *
 * The count lives in the shared `rate_limit` table: `lastRequest` is the start of the window, and moves to the try
 * that reached the limit, so the lock lasts the full window from there.
 */
export function takePasswordAttempt(db: Db, email: string, now = Date.now()): PasswordAttempt {
  const key = keyOf(email);
  return db.transaction((tx) => {
    const retryAfter = passwordLockedFor(tx, email, now);
    if (retryAfter > 0) {
      return { retryAfter, isLast: false };
    }
    const row = tx.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
    const running = row && isInWindow(row.lastRequest, now) ? row : undefined;
    const count = running ? running.count + 1 : 1;
    const isLast = count === passwordLockout.maxFailures;
    const lastRequest = running && !isLast ? running.lastRequest : now;
    tx.insert(rateLimit)
      .values({ id: crypto.randomUUID(), key, count, lastRequest })
      .onConflictDoUpdate({ target: rateLimit.key, set: { count, lastRequest } })
      .run();
    return { retryAfter: 0, isLast };
  });
}

/** Gives a try back that turned out not to be a password check (a request that was not valid, a suspended account) */
function returnPasswordAttempt(db: Db, email: string): void {
  db.update(rateLimit).set({ count: sql`${rateLimit.count} - 1` }).where(and(eq(rateLimit.key, keyOf(email)), gt(rateLimit.count, 0))).run();
}

export function clearPasswordFailures(db: Db, email: string): void {
  db.delete(rateLimit).where(eq(rateLimit.key, keyOf(email))).run();
}

const signInPath = "/sign-in/email";
// Better Auth routes that check the signed-in user's password (`currentPassword`, or `password` for 2FA)
const sessionPasswordPaths = new Set(["/change-password", "/two-factor/enable", "/two-factor/disable", "/two-factor/get-totp-uri", "/two-factor/generate-backup-codes"]);

async function checkedEmail(ctx: HookContext): Promise<string | undefined> {
  if (ctx.path === signInPath) {
    return typeof ctx.body?.email === "string" ? ctx.body.email : undefined;
  }
  if (sessionPasswordPaths.has(ctx.path)) {
    return (ctx.context.session ?? (await getSessionFromCtx(ctx)))?.user.email;
  }
  return undefined;
}

function logLocked(db: Db, log: Logger, email: string, ip: string | undefined): void {
  log.warn("auth", "Password checks locked after too many wrong passwords", {
    ...accountOf(db, email),
    failures: passwordLockout.maxFailures,
    lockedMinutes: passwordLockout.windowSeconds / 60,
    ip,
  });
}

/**
 * A password check of our own (account deletion, the reauthentication for change email and unlink), counted like
 * sign-in: refused while the address is locked (`retryAfter` > 0), every check counts, the right password clears.
 */
export async function checkCountedPassword(db: Db, log: Logger, email: string, verify: () => Promise<boolean>, ip?: string): Promise<{ ok: boolean; retryAfter: number }> {
  const { retryAfter, isLast } = takePasswordAttempt(db, email);
  if (retryAfter > 0) {
    log.warn("auth", "Password check refused: too many wrong passwords", { ...accountOf(db, email), retryAfter, ip });
    return { ok: false, retryAfter };
  }
  if (await verify()) {
    clearPasswordFailures(db, email);
    return { ok: true, retryAfter: 0 };
  }
  if (isLast) {
    logLocked(db, log, email, ip);
  }
  return { ok: false, retryAfter: 0 };
}

/** Requests whose try reached the limit, from the before hook to the after hook, which knows whether the password was wrong */
const lastAttempts = new WeakSet<Request>();

/** Before hook: takes a try for the password check, and refuses the check of a locked address, even with the right password */
export async function refuseLockedPassword(db: Db, log: Logger, ctx: HookContext): Promise<void> {
  const email = await checkedEmail(ctx);
  if (!email) {
    return;
  }
  const { retryAfter, isLast } = takePasswordAttempt(db, email);
  if (isLast && ctx.request) {
    lastAttempts.add(ctx.request);
  }
  if (retryAfter > 0) {
    log.warn("auth", "Password check refused: too many wrong passwords", { ...accountOf(db, email), retryAfter, ip: clientIpOf(ctx) });
    throw new APIError("TOO_MANY_REQUESTS", { message: "Too many wrong passwords. Try again later.", code: "PASSWORD_LOCKED", retryAfter }, { "Retry-After": String(retryAfter) });
  }
}

/** After hook: a wrong password keeps its try, the right one gives all of them back, anything else its own */
export async function settlePasswordAttempt(db: Db, log: Logger, ctx: HookContext): Promise<void> {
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
  if (!wrong) {
    returnPasswordAttempt(db, email);
  } else if (ctx.request && lastAttempts.has(ctx.request)) {
    logLocked(db, log, email, clientIpOf(ctx));
  }
}
