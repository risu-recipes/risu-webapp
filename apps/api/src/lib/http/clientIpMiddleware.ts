import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import { createIpMatcher, resolveClientIp } from "./clientIp";

/** Puts the client's address on the request: the socket address, or `X-Forwarded-For` when that comes from a trusted proxy */
export function resolveClient(trustedProxies: readonly string[]): MiddlewareHandler<AppEnv> {
  const isTrustedProxy = createIpMatcher(trustedProxies);
  return async (c, next) => {
    c.set("clientIp", resolveClientIp(c.env?.peerIp, c.req.header("x-forwarded-for"), isTrustedProxy));
    await next();
  };
}
