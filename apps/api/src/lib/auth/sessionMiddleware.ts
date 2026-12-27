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
 * null for visitors. A bearer key or AI token wins over a cookie; bad or disabled keys 401, no fallback.
 * access.ts limits routes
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
        // Anyone can send junk tokens (apps send expired ones once): rate limit, log at debug so the admin log is not
        // flooded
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
    // Public responses may be shared-cached with all headers, so no login cookie; it goes with the next response
    if (/\bpublic\b/i.test(c.res.headers.get("Cache-Control") ?? "")) {
      return;
    }
    // Move the cookie with the session's extended end, or the browser drops it after `session_days`
    for (const cookie of headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
  };
}
