import type { MiddlewareHandler } from "hono";
import type { AppContext } from "../../context";
import type { Auth } from "./createAuth";
import type { AppEnv } from "./types";
import { HTTPException } from "hono/http-exception";
import { bearerKeyOf } from "../apiKeys/apiKeys";
import { rateLimitSubject } from "../http/clientIp";
import { RateLimitedException } from "../http/errors";
import { consumeRateLimit, limitAction } from "../http/rateLimit";
import { looksLikeAccessToken } from "../oauth/tokens";
import { authenticateBearer, isOAuthResourcePath } from "./bearer";
import { configuredRateLimits, rateLimits } from "./rateLimits";

export function sessionOfHeaders(auth: Auth, headers: Headers) {
  return auth.api.getSession({ headers });
}

type Ctx = Pick<AppContext, "auth" | "db" | "config" | "log">;

/**
 * Puts the user of the request on it (null for visitors); the guards in permissions.ts decide what that allows.
 * An `Authorization: Bearer risu_...` header (an API key, or at the MCP endpoint the access token of a connected AI) authenticates as
 * its user and wins over a cookie; a bad key is a 401 instead of falling back to the session, and so is any key while `api.enabled` is off. Which
 * routes a key may reach is access.ts.
 */
export function loadSession(ctx: Ctx): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const secret = bearerKeyOf(c.req.raw.headers);
    if (secret) {
      if (!ctx.config.api.enabled) {
        throw new HTTPException(401, { message: "API keys are turned off on this server" });
      }
      const found = authenticateBearer(ctx, secret, c.req.path);
      if (!found) {
        const ip = c.get("clientIp");
        if (looksLikeAccessToken(secret) && !isOAuthResourcePath(c.req.path)) {
          throw new HTTPException(401, { message: "Access tokens of connected AIs only work at the MCP endpoint; use an API key here" });
        }
        if (looksLikeAccessToken(secret)) {
          // An expired access token is routine (the app refreshes it), and made-up ones cost nothing to send: no
          // warning in the admin log, and a limit per address on guessing
          limitAction(ctx, `bearer-failure:${ip ? rateLimitSubject(ip) : "unknown"}`, rateLimits.bearerFailure);
          ctx.log.debug("auth", "Refused an invalid or expired access token", { ip });
          throw new HTTPException(401, { message: "Invalid or expired access token" });
        }
        ctx.log.warn("auth", "Refused an invalid or expired API key", { ip });
        throw new HTTPException(401, { message: "Invalid or expired API key" });
      }
      if (ctx.config.auth.rate_limit.enabled) {
        const result = consumeRateLimit(ctx.db, `risu:api-key:${found.key.id}`, configuredRateLimits(ctx.config).apiKey);
        if (!result.allowed) {
          throw new RateLimitedException(result.retryAfter);
        }
      }
      c.set("user", found.user);
      c.set("session", null);
      c.set("apiKey", found.key);
      return next();
    }
    const { headers, response: result } = await ctx.auth.api.getSession({ headers: c.req.raw.headers, returnHeaders: true });
    c.set("user", result?.user ?? null);
    c.set("session", result?.session ?? null);
    c.set("apiKey", null);
    await next();
    // Better Auth moves the session's end on use; the cookie has to move with it or the browser drops it after `session_days`
    for (const cookie of headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
  };
}
