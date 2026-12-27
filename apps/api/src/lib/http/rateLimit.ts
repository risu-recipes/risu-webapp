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
 * Uses Better Auth's `rate_limit` table ("risu:" keys). Windows are fixed from the first request, as a moving
 * one never ends for steady polling. One transaction, so `max` holds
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

/** Seconds to wait, undefined if allowed. Counts nothing */
export function rateLimitWait(db: Reader, key: string, rule: RateRule, now = Date.now()): number | undefined {
  const windowMs = rule.window * 1000;
  const row = db.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
  if (!row || now - row.lastRequest >= windowMs || row.count < rule.max) {
    return undefined;
  }
  return secondsLeft(row.lastRequest, windowMs, now);
}

/** Unknown addresses share one bucket, the safe side */
export function clientSubject(c: { get: (key: "clientIp") => string | undefined }): string {
  const ip = c.get("clientIp");
  return ip ? rateLimitSubject(ip) : "unknown";
}

/** Mount after requireUser */
export function limitPerUser(ctx: DbConfigCtx, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    if (user) {
      limitAction(ctx, `${name}:user:${user.id}`, rule);
    }
    await next();
  };
}

/** 429 with `Retry-After`; only when `auth.rate_limit.enabled` */
export function limitRequests(ctx: DbConfigCtx, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    limitAction(ctx, `${name}:${clientSubject(c)}`, rule);
    await next();
  };
}

/** For plain-link downloads: 204 or 429 up front without counting, as a refusal would look like a failed download */
export function answerRateLimit(ctx: DbConfigCtx, name: string, rule: RateRule): Handler<AppEnv> {
  return (c) => {
    const wait = ctx.config.auth.rate_limit.enabled ? rateLimitWait(ctx.db, `risu:${name}:${clientSubject(c)}`, rule) : undefined;
    if (wait !== undefined) {
      throw new RateLimitedException(wait);
    }
    return c.body(null, 204);
  };
}

/** One budget per address; signed-in users and API keys pass */
export function limitVisitors(ctx: DbConfigCtx): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!c.get("user")) {
      limitAction(ctx, `visitor:${clientSubject(c)}`, rateLimits.visitor);
    }
    await next();
  };
}

/** Throws 429 `rate_limited` */
export function limitAction(ctx: DbConfigCtx, key: string, rule: RateRule, message?: string): void {
  if (!ctx.config.auth.rate_limit.enabled) {
    return;
  }
  const result = consumeRateLimit(ctx.db, `risu:${key}`, rule);
  if (!result.allowed) {
    throw new RateLimitedException(result.retryAfter, message);
  }
}
