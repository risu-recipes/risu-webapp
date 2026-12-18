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
    return runInOidcScope(async () => withRetryAfter(await ctx.auth.handler(new Request(c.req.raw, { headers }))));
  };
}

/**
 * Better Auth's own limiter answers 429 with a non-standard `X-Retry-After`; our hooks send `Retry-After`. Every 429
 * leaves with `Retry-After`, and with `retryAfter` in the JSON body too, since the auth client in the browser only
 * hands the body to the app.
 */
export async function withRetryAfter(response: Response): Promise<Response> {
  if (response.status !== 429) {
    return response;
  }
  const seconds = Number(response.headers.get("retry-after") ?? response.headers.get("x-retry-after"));
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return response;
  }
  const retryAfter = Math.ceil(seconds);
  const headers = new Headers(response.headers);
  headers.set("Retry-After", String(retryAfter));
  headers.delete("Content-Length");
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    return new Response(text, { status: 429, statusText: response.statusText, headers });
  }
  const withWait = typeof body === "object" && body !== null && !Array.isArray(body) ? { ...body, retryAfter } : body;
  return new Response(JSON.stringify(withWait), { status: 429, statusText: response.statusText, headers });
}
