import type { Context } from "hono";
import type { AppContext } from "../../context";
import type { ImageRef } from "../storage/keys";
import { CodedHttpException } from "../http/errors";
import { etagMatches } from "../http/etag";
import { imageKey } from "../storage/keys";

export const imageNotFound = () => new CodedHttpException(404, "not_found", "Image not found");

/**
 * The file of one image with its cache headers. `open` is for images anyone may load, which browsers
 * and proxies may keep for a day (not for good: a recipe made private should drop out of shared caches);
 * everything else stays private. Throws 404 when `allowed` is false.
 */
export async function sendImage(ctx: AppContext, c: Context, imageRef: ImageRef, allowed: boolean, open: boolean) {
  const row = allowed ? ctx.images.find(imageRef) : null;
  const object = row ? await ctx.storage.get(imageKey(imageRef)) : null;
  if (!row || !object) {
    throw imageNotFound();
  }
  const etag = `"${row.updatedAt.getTime()}-${row.sizeBytes}"`;
  const versioned = c.req.query("v") !== undefined;
  // A versioned URL changes with the image; without the version the browser has to ask again
  const cacheControl = !versioned ? `${open ? "public" : "private"}, max-age=0, must-revalidate` : `${open ? "public" : "private"}, max-age=86400`;
  const headers = { "ETag": etag, "Cache-Control": cacheControl, "X-Content-Type-Options": "nosniff" };
  if (etagMatches(c.req.header("if-none-match"), etag)) {
    void object.body.cancel();
    return c.body(null, 304, headers);
  }
  return c.body(object.body, 200, { ...headers, "Content-Type": object.contentType, "Content-Length": String(object.size) });
}
