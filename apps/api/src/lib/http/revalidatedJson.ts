import type { Context } from "hono";
import { contentEtag, etagMatches } from "./etag";

/**
 * Answers with JSON that is large and made for one viewer: an empty 304 when the client still has the same one (its
 * `If-None-Match`). For lists that are the same for everyone, see `negotiateJson`.
 */
export function sendRevalidatedJson(c: Context, value: unknown): Response {
  const json = JSON.stringify(value);
  const etag = contentEtag(json);
  const headers = { "ETag": etag, "Cache-Control": "private, no-cache", "Vary": "Accept-Encoding" };
  if (etagMatches(c.req.header("If-None-Match"), etag)) {
    return c.body(null, 304, headers);
  }
  return c.body(json, 200, { ...headers, "Content-Type": "application/json; charset=UTF-8" });
}
