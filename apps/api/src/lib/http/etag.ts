import { createHash } from "node:crypto";

/** The tag of an answer that is made anew for every request: the same body has the same one */
export function contentEtag(body: string): string {
  return `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
}

/**
 * Whether an `If-None-Match` header matches `etag`. It may be `*` or a comma list, and proxies and calendar
 * apps send weak (`W/`) forms of our tags; If-None-Match compares weakly (RFC 9110, 13.1.2).
 */
export function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) {
    return false;
  }
  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return header.trim() === "*" || header.split(",").some((tag) => opaque(tag) === opaque(etag));
}
