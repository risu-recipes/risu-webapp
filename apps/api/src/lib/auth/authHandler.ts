import type { Context } from "hono";
import type { AppContext } from "../../context";
import type { AppEnv } from "./types";
import { clientIpHeader } from "../http/clientIpHeader";
import { runInOidcScope } from "./oidc/oidcScope";

/** Better Auth only sees the client IP from clientIpMiddleware.ts, so a spoofed X-Forwarded-For cannot fool it */
export function authHandler(ctx: AppContext) {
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
 * Better Auth sends non-standard `X-Retry-After`; set `Retry-After` and `retryAfter` in the body (the web client
 * only sees the body)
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
