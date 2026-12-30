import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import { RateLimitedException } from "./errors";

const retryAfterSeconds = 10;

/** For requests that hold much memory for minutes: 429 while the person has `max` of them open. Mount after requireUser */
export function limitAtOnce(max: number): MiddlewareHandler<AppEnv> {
  const open = new Map<string, number>();
  return async (c, next) => {
    const userId = c.get("user")?.id;
    if (!userId) {
      return next();
    }
    const count = open.get(userId) ?? 0;
    if (count >= max) {
      throw new RateLimitedException(retryAfterSeconds);
    }
    open.set(userId, count + 1);
    try {
      await next();
    } finally {
      const left = open.get(userId)! - 1;
      if (left > 0) {
        open.set(userId, left);
      } else {
        open.delete(userId);
      }
    }
  };
}
