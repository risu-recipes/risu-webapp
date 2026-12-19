import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import type { Logger } from "../logging/logger";
import { createIpMatcher, resolveClientIp } from "./clientIp";

/**
 * Puts the client's address on the request: the socket address, or `X-Forwarded-For` when that comes from a trusted
 * proxy. Behind a proxy nobody declared, every visitor has the proxy's address and shares its rate limits, which is
 * easy to miss, so the first such request is logged once.
 */
export function resolveClient(trustedProxies: readonly string[], log?: Logger): MiddlewareHandler<AppEnv> {
  const isTrustedProxy = createIpMatcher(trustedProxies);
  let warned = trustedProxies.length > 0;
  return async (c, next) => {
    const forwardedFor = c.req.header("x-forwarded-for");
    if (!warned && forwardedFor) {
      warned = true;
      log?.warn("config", "Requests come through a proxy, but server.trusted_proxies is empty: every visitor gets the proxy's address and shares its rate limits. Set RISU_SERVER_TRUSTED_PROXIES to the proxy's address.", { peerIp: c.env?.peerIp });
    }
    c.set("clientIp", resolveClientIp(c.env?.peerIp, forwardedFor, isTrustedProxy));
    await next();
  };
}
