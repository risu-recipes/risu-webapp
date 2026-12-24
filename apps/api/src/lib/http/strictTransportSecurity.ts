import type { MiddlewareHandler } from "hono";

const hstsValue = "max-age=31536000";

/**
 * HSTS makes browsers refuse plain http for this host from then on, so it is only sent when the instance is
 * known to be served over https: the public URL is https, or this very request came in over https. A
 * self-hosted instance on plain http never gets it.
 */
export function strictTransportSecurity(publicUrl: string): MiddlewareHandler {
  const publicIsHttps = new URL(publicUrl).protocol === "https:";
  return async (c, next) => {
    await next();
    if (publicIsHttps || new URL(c.req.url).protocol === "https:") {
      c.res.headers.set("Strict-Transport-Security", hstsValue);
    }
  };
}
