import type { Db, Reader } from "../../../db/connection";
import type { Logger } from "../../logging/logger";
import type { HookContext } from "../types";
import { APIError, getSessionFromCtx, isAPIError } from "better-auth/api";
import { and, eq, gt, sql } from "drizzle-orm";
import { rateLimit } from "../../../db/schema";
import { accountOf, clientIpOf } from "../authLog";

/** Always on, even with `auth.rate_limit.enabled` off: it stops guessing, not load */
export const passwordLockout = { maxFailures: 10, windowSeconds: 15 * 60 };

// Keyed by address, so unknown addresses lock the same way
const keyOf = (email: string) => `risu:password-lock:${email.trim().toLowerCase()}`;

const windowMs = passwordLockout.windowSeconds * 1000;
/** A future start (wrong clock) would lock until then */
const isInWindow = (start: number, now: number) => start <= now && now - start < windowMs;

/** Seconds; 0 when not locked */
export function passwordLockedFor(db: Reader, email: string, now = Date.now()): number {
  const row = db.select().from(rateLimit).where(eq(rateLimit.key, keyOf(email))).get();
  return row && row.count >= passwordLockout.maxFailures && isInWindow(row.lastRequest, now) ? Math.ceil((row.lastRequest + windowMs - now) / 1000) : 0;
}

export interface PasswordAttempt {
  /** Seconds; while > 0 the password must not be checked */
  retryAfter: number;
  /** Limit reached: locked unless the password is right */
  isLast: boolean;
}

/**
 * Count before checking, or parallel guesses slip through. `lastRequest` (window start) moves to the limiting
 * try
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

/** For tries that were no password check (invalid request, suspended account) */
function returnPasswordAttempt(db: Db, email: string): void {
  db.update(rateLimit).set({ count: sql`${rateLimit.count} - 1` }).where(and(eq(rateLimit.key, keyOf(email)), gt(rateLimit.count, 0))).run();
}

export function clearPasswordFailures(db: Db, email: string): void {
  db.delete(rateLimit).where(eq(rateLimit.key, keyOf(email))).run();
}

const signInPath = "/sign-in/email";
// `currentPassword`, or `password` for 2FA
const sessionPasswordPaths = new Set(["/change-password", "/two-factor/enable", "/two-factor/disable", "/two-factor/get-totp-uri", "/two-factor/generate-backup-codes"]);

async function addressOf(ctx: HookContext): Promise<string | undefined> {
  if (ctx.path === signInPath) {
    return typeof ctx.body?.email === "string" ? ctx.body.email : undefined;
  }
  if (sessionPasswordPaths.has(ctx.path)) {
    return (ctx.context.session ?? (await getSessionFromCtx(ctx)))?.user.email;
  }
  return undefined;
}

/** `exemptEmail` is never counted: a demo's login is public, so anyone could lock it */
async function checkedEmail(ctx: HookContext, exemptEmail: string | undefined): Promise<string | undefined> {
  const email = await addressOf(ctx);
  return email && exemptEmail && keyOf(email) === keyOf(exemptEmail) ? undefined : email;
}

function logLocked(db: Db, log: Logger, email: string, ip: string | undefined): void {
  log.warn("auth", "Password checks locked after too many wrong passwords", {
    ...accountOf(db, email),
    failures: passwordLockout.maxFailures,
    lockedMinutes: passwordLockout.windowSeconds / 60,
    ip,
  });
}

/** For our own checks (deletion, reauth), counted like sign-in */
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

/** Lets the after hook know which requests hit the limit */
const lastAttempts = new WeakSet<Request>();

/** Refuses a locked address even with the right password */
export async function refuseLockedPassword(db: Db, log: Logger, ctx: HookContext, exemptEmail?: string): Promise<void> {
  const email = await checkedEmail(ctx, exemptEmail);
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

/** A wrong password keeps its try, the right one gives all tries back, and anything else gives back only its own */
export async function settlePasswordAttempt(db: Db, log: Logger, ctx: HookContext, exemptEmail?: string): Promise<void> {
  const email = await checkedEmail(ctx, exemptEmail);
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
