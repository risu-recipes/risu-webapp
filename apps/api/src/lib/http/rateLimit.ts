import type { MiddlewareHandler } from "hono";
import type { AppContext } from "../../context";
import type { AppEnv } from "../auth/types";
import { eq, lt } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { rateLimit } from "../../db/schema";
import { rateLimitSubject } from "./clientIp";

export interface RateRule {
  /** Seconds */
  window: number;
  max: number;
}

type Db = AppContext["db"];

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
      tx.delete(rateLimit).where(lt(rateLimit.lastRequest, now - 24 * 60 * 60 * 1000)).run();
      return { allowed: true } as const;
    }
    if (now - row.lastRequest >= windowMs) {
      tx.update(rateLimit).set({ count: 1, lastRequest: now }).where(eq(rateLimit.id, row.id)).run();
      return { allowed: true } as const;
    }
    if (row.count >= rule.max) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((row.lastRequest + windowMs - now) / 1000)) } as const;
    }
    tx.update(rateLimit).set({ count: row.count + 1 }).where(eq(rateLimit.id, row.id)).run();
    return { allowed: true } as const;
  });
}

/** Limits a route per signed-in user (mount it after requireUser); answers 429 like limitRequests */
export function limitPerUser(ctx: Pick<AppContext, "db" | "config">, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    if (ctx.config.auth.rate_limit.enabled && user) {
      const result = consumeRateLimit(ctx.db, `risu:${name}:user:${user.id}`, rule);
      if (!result.allowed) {
        c.header("Retry-After", String(result.retryAfter));
        throw new HTTPException(429, { message: "Too many requests, try again later" });
      }
    }
    await next();
  };
}

/** Limits a route per client address; answers 429 `rate_limited` when `auth.rate_limit.enabled` is on and the client is over `rule` */
export function limitRequests(ctx: Pick<AppContext, "db" | "config">, name: string, rule: RateRule): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (ctx.config.auth.rate_limit.enabled) {
      // Without a known address everyone shares one bucket, which is the safe side
      const ip = c.get("clientIp");
      const result = consumeRateLimit(ctx.db, `risu:${name}:${ip ? rateLimitSubject(ip) : "unknown"}`, rule);
      if (!result.allowed) {
        c.header("Retry-After", String(result.retryAfter));
        throw new HTTPException(429, { message: "Too many requests, try again later" });
      }
    }
    await next();
  };
}

/** Counts one action for `key` (an account, a household, an address) and throws 429 `rate_limited` when it is over `rule` */
export function limitAction(ctx: Pick<AppContext, "db" | "config">, key: string, rule: RateRule): void {
  if (ctx.config.auth.rate_limit.enabled && !consumeRateLimit(ctx.db, `risu:${key}`, rule).allowed) {
    throw new HTTPException(429, { message: "Too many requests, try again later" });
  }
}
