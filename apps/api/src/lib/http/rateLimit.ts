import type { Handler, MiddlewareHandler } from "hono";
import type { DbConfigCtx } from "../../context";
import type { Db, Reader } from "../../db/connection";
import type { AppEnv } from "../auth/types";
import { dayMs } from "@risu/shared/calendarDate";
import { eq, lt } from "drizzle-orm";
import { rateLimit } from "../../db/schema";
import { rateLimitSubject } from "./clientIp";
import { RateLimitedException } from "./errors";
import { rateLimits } from "./rateLimits";

export interface RateRule {
  /** Seconds */
  window: number;
  max: number;
}

const secondsLeft = (windowStart: number, windowMs: number, now: number) => Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));

/**
 * Counts one request for `key` in the `rate_limit` table (the one Better Auth uses too, our keys start
 * with "risu:"). Fixed windows: `lastRequest` holds the start of the current window, which begins with the
 * first request and ends `window` seconds later however many requests came in. A window that moved with
 * every request would never end for a client polling steadily, which then hits `max` sooner or later.
 * Runs in one transaction, so concurrent requests cannot slip past `max`.
 */
export function consumeRateLimit(db: Db, key: string, rule: RateRule, now = Date.now()): { allowed: true } | { allowed: false; retryAfter: number } {
  const windowMs = rule.window * 1000;
  return db.transaction((tx) => {
    const row = tx.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
    if (!row) {
      tx.insert(rateLimit).values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now }).run();
      // Old rows of other keys go away with the next new key; Better Auth prunes by its own windows
      tx.delete(rateLimit).where(lt(rateLimit.lastRequest, now - dayMs)).run();
      return { allowed: true } as const;
    }
    if (now - row.lastRequest >= windowMs) {
      tx.update(rateLimit).set({ count: 1, lastRequest: now }).where(eq(rateLimit.id, row.id)).run();
      return { allowed: true } as const;
    }
    if (row.count >= rule.max) {
      return { allowed: false, retryAfter: secondsLeft(row.lastRequest, windowMs, now) } as const;
    }
    tx.update(rateLimit).set({ count: row.count + 1 }).where(eq(rateLimit.id, row.id)).run();
    return { allowed: true } as const;
  });
}

/** The seconds until `key` may ask again, or undefined while its next request would pass. Counts nothing */
export function rateLimitWait(db: Reader, key: string, rule: RateRule, now = Date.now()): number | undefined {
  const windowMs = rule.window * 1000;
  const row = db.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
  if (!row || now - row.lastRequest >= windowMs || row.count < rule.max) {
    return undefined;
  }
  return secondsLeft(row.lastRequest, windowMs, now);
}

/** The rate limit key part for the request's client address. Without a known address everyone shares one bucket, which is the safe side */
export function clientSubject(c: { get: (key: "clientIp") => string | undefined }): string {
  const ip = c.get("clientIp");
  return ip ? rateLimitSubject(ip) : "unknown";
}

/** Limits a route per signed-in user (mount it after requireUser); answers 429 like limitRequests */
export function limitPerUser(ctx: DbConfigCtx, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    if (user) {
      limitAction(ctx, `${name}:user:${user.id}`, rule);
    }
    await next();
  };
}

/** Limits a route per client address; answers 429 `rate_limited` with `Retry-After` when `auth.rate_limit.enabled` is on and the client is over `rule` */
export function limitRequests(ctx: DbConfigCtx, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    limitAction(ctx, `${name}:${clientSubject(c)}`, rule);
    await next();
  };
}

/**
 * For a download the web app follows as a plain link, where the browser would show a refusal as its own failed download:
 * answers what `limitRequests` with the same name and rule would say to the client's next request, without counting it.
 * 204, or the same 429 `rate_limited`. The guards mounted before it answer as they do for the download.
 */
export function answerRateLimit(ctx: DbConfigCtx, name: string, rule: RateRule): Handler<AppEnv> {
  return (c) => {
    const wait = ctx.config.auth.rate_limit.enabled ? rateLimitWait(ctx.db, `risu:${name}:${clientSubject(c)}`, rule) : undefined;
    if (wait !== undefined) {
      throw new RateLimitedException(wait);
    }
    return c.body(null, 204);
  };
}

/** Limits visitors per client address over all routes that use this together; signed-in users and API keys pass */
export function limitVisitors(ctx: DbConfigCtx): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!c.get("user")) {
      limitAction(ctx, `visitor:${clientSubject(c)}`, rateLimits.visitor);
    }
    await next();
  };
}

/** Counts one action for `key` (an account, a household, an address) and throws 429 `rate_limited` when it is over `rule` */
export function limitAction(ctx: DbConfigCtx, key: string, rule: RateRule, message?: string): void {
  if (!ctx.config.auth.rate_limit.enabled) {
    return;
  }
  const result = consumeRateLimit(ctx.db, `risu:${key}`, rule);
  if (!result.allowed) {
    throw new RateLimitedException(result.retryAfter, message);
  }
}
