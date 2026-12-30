import type { Context } from "hono";

/** For a picture from elsewhere, so nobody there sees the viewer. Nothing is stored; the browser may cache it */
export function passPicture(c: Context, { contentType, body }: { contentType: string; body: ReadableStream<Uint8Array> }): Response {
  return c.body(body, 200, { "Content-Type": contentType, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
}
