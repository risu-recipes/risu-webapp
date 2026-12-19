import type { Context } from "hono";
import { isJsonLikeBody } from "./jsonBodyLimit";

/**
 * The JSON body of a request; malformed or missing bodies become null, which the zod schema then rejects. A body
 * of another content type (an upload, say) is not read at all: the JSON body limit does not apply to it.
 */
export async function parseJsonBody(c: Context): Promise<unknown> {
  return isJsonLikeBody(c.req.header("content-type")) ? c.req.json().catch(() => null) : null;
}
