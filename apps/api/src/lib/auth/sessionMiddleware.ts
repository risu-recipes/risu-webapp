import type { MiddlewareHandler } from "hono";
import type { AppContext } from "../../context";
import type { AppEnv } from "./types";
import { bearerKeyOf } from "../apiKeys/apiKeys";
import { CodedHttpException } from "../http/errors";
import { clientSubject, limitAction } from "../http/rateLimit";
import { configuredRateLimits, rateLimits } from "../http/rateLimits";
import { looksLikeAccessToken } from "../oauth/tokens";
import { authenticateBearer, isOAuthResourcePath } from "./bearer";

/**
 * Puts the user of the request on it (null for visitors); the guards in permissions.ts decide what that allows.
 * An `Authorization: Bearer risu_...` header (an API key, or at the MCP endpoint the access token of a connected AI) authenticates as
 * its user and wins over a cookie; a bad key is a 401 instead of falling back to the session, and so is any key while `api.enabled` is off. Which
 * routes a key may reach is access.ts.
 */
export function loadSession(ctx: AppContext): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const secret = bearerKeyOf(c.req.raw.headers);
    if (secret) {
      if (!ctx.config.api.enabled) {
        throw new CodedHttpException(401, "unauthorized", "API keys are turned off on this server");
      }
      const found = authenticateBearer(ctx, secret, c.req.path);
      if (!found) {
        if (looksLikeAccessToken(secret) && !isOAuthResourcePath(c.req.path)) {
          throw new CodedHttpException(401, "unauthorized", "Access tokens of connected AIs only work at the MCP endpoint; use an API key here");
        }
        // Anyone can send made-up keys and tokens, and an app sends an expired access token once before it refreshes:
        // they are limited per address, and logged at debug only, so they cannot push the entries that matter out of
        // the admin log
        limitAction(ctx, `bearer-refused:${clientSubject(c)}`, rateLimits.refusedBearer);
        if (looksLikeAccessToken(secret)) {
          ctx.log.debug("auth", "Refused an invalid or expired access token", { ip: c.get("clientIp") });
          throw new CodedHttpException(401, "unauthorized", "Invalid or expired access token");
        }
        ctx.log.debug("auth", "Refused an invalid or expired API key", { ip: c.get("clientIp") });
        throw new CodedHttpException(401, "unauthorized", "Invalid or expired API key");
      }
      limitAction(ctx, `api-key:${found.key.id}`, configuredRateLimits(ctx.config).apiKey);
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
    // An answer that says it is the same for everybody (a public picture, the API description) may be kept by a shared
    // cache with all its headers: it must not carry one person's login. The session itself has moved; the cookie goes
    // out with the next move, which is long before it would end
    if (/\bpublic\b/i.test(c.res.headers.get("Cache-Control") ?? "")) {
      return;
    }
    // Better Auth moves the session's end on use; the cookie has to move with it or the browser drops it after `session_days`
    for (const cookie of headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
  };
}
