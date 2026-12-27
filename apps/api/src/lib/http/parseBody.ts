import type { Context } from "hono";
import { isJsonLikeBody } from "./jsonBodyLimit";

/** Null if malformed or missing. Other content types are not read, as the JSON limit skips them */
export async function parseJsonBody(c: Context): Promise<unknown> {
  return isJsonLikeBody(c.req.header("content-type")) ? c.req.json().catch(() => null) : null;
}
