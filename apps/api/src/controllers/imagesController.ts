import type { Context } from "hono";
import type { AppContext } from "../context";
import type { ImageTarget } from "../lib/images/imageAccess";
import type { ImageRef } from "../lib/storage/keys";
import { CodedHttpException } from "../lib/http/errors";
import { etagMatches } from "../lib/http/etag";
import { canReadImage } from "../lib/images/imageAccess";
import { viewerOf } from "../lib/recipes/permissions";
import { imageKey, isSafeId } from "../lib/storage/keys";

export const notFound = () => new CodedHttpException(404, "not_found", "Image not found");

/**
 * The file of one image with its cache headers. `open` is for images anyone may load, which browsers
 * and proxies may keep for a day (not for good: a recipe made private should drop out of shared caches);
 * everything else stays private. Throws 404 when `allowed` is false.
 */
export async function sendImage(ctx: AppContext, c: Context, imageRef: ImageRef, allowed: boolean, open: boolean) {
  const row = allowed ? ctx.images.find(imageRef) : null;
  const object = row ? await ctx.storage.get(imageKey(imageRef)) : null;
  if (!row || !object) {
    throw notFound();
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

/** The permission check and the file for one image request; `ref` is built from the route's params */
function serve(ctx: AppContext, ref: (c: Context) => ImageRef) {
  return async (c: Context) => {
    const viewer = viewerOf(c);
    const params = c.req.param();
    if (!Object.values(params).every((value) => value !== undefined && isSafeId(value))) {
      throw notFound();
    }
    const imageRef = ref(c);
    const target: ImageTarget = "userId" in imageRef ? { avatarOfUser: imageRef.userId } : "collectionId" in imageRef ? { collectionId: imageRef.collectionId } : { recipeId: imageRef.recipeId };
    // Only what a visitor may load right now goes into shared caches
    const open = canReadImage(ctx, null, target);
    return sendImage(ctx, c, imageRef, canReadImage(ctx, viewer, target), open);
  };
}

export function getCover(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "cover", recipeId: c.req.param("id") ?? "" }));
}

export function getCoverThumb(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "cover-thumb", recipeId: c.req.param("id") ?? "" }));
}

export function getStepPicture(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "step", recipeId: c.req.param("id") ?? "", stepId: c.req.param("stepId") ?? "" }));
}

export function getAvatar(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "avatar", userId: c.req.param("userId") ?? "" }));
}

export function getCollectionCover(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "collection-cover", collectionId: c.req.param("id") ?? "" }));
}

export function getCollectionCoverThumb(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "collection-cover-thumb", collectionId: c.req.param("id") ?? "" }));
}
