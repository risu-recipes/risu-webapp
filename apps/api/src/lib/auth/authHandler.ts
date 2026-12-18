import type { Context } from "hono";
import type { AppContext } from "../../context";
import type { AppEnv } from "./types";
import { clientIpHeader } from "../http/clientIpHeader";
import { runInOidcScope } from "./oidcScope";

/**
 * Hands a request to Better Auth. The client address Better Auth sees is the one resolved by
 * lib/http/clientIpMiddleware.ts (a client's own copy of our header is dropped), so its rate limits
 * and session records cannot be fooled with a spoofed X-Forwarded-For.
 */
export function authHandler(ctx: Pick<AppContext, "auth">) {
  return (c: Context<AppEnv>) => {
    const headers = new Headers(c.req.raw.headers);
    headers.delete(clientIpHeader);
    const ip = c.get("clientIp");
    if (ip) {
      headers.set(clientIpHeader, ip);
    }
    return runInOidcScope(async () => ctx.auth.handler(new Request(c.req.raw, { headers })));
  };
}
