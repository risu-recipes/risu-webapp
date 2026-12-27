import type { Context } from "hono";
import { contentEtag, etagMatches } from "./etag";

/** 304 on matching `If-None-Match`, for per-viewer lists; shared ones use `negotiateJson` */
export function sendRevalidatedJson(c: Context, value: unknown): Response {
  const json = JSON.stringify(value);
  const etag = contentEtag(json);
  const headers = { "ETag": etag, "Cache-Control": "private, no-cache", "Vary": "Accept-Encoding" };
  if (etagMatches(c.req.header("If-None-Match"), etag)) {
    return c.body(null, 304, headers);
  }
  return c.body(json, 200, { ...headers, "Content-Type": "application/json; charset=UTF-8" });
}
