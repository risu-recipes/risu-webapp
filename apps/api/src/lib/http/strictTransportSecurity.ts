import type { MiddlewareHandler } from "hono";

const hstsValue = "max-age=31536000";

/** HSTS blocks plain http for good, so it is sent only when the public URL or the request is https */
export function strictTransportSecurity(publicUrl: string): MiddlewareHandler {
  const publicIsHttps = new URL(publicUrl).protocol === "https:";
  return async (c, next) => {
    await next();
    if (publicIsHttps || new URL(c.req.url).protocol === "https:") {
      c.res.headers.set("Strict-Transport-Security", hstsValue);
    }
  };
}
