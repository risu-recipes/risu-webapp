import type { Context } from "hono";

/** The JSON body of a request; malformed or missing bodies become null, which the zod schema then rejects */
export function parseJsonBody(c: Context): Promise<unknown> {
  return c.req.json().catch(() => null);
}
