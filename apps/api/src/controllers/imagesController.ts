import type { Context } from "hono";
import type { AppContext } from "../context";
import type { ImageTarget } from "../lib/images/imageAccess";
import type { ImageRef } from "../lib/storage/keys";
import { viewerOf } from "../lib/auth/permissions";
import { pathParam } from "../lib/http/pathParam";
import { canReadImage } from "../lib/images/imageAccess";
import { imageNotFound, sendImage } from "../lib/images/sendImage";
import { isSafeId } from "../lib/storage/keys";

/** The permission check and the file for one image request; `ref` is built from the route's params */
function serve(ctx: AppContext, ref: (c: Context) => ImageRef) {
  return async (c: Context) => {
    const viewer = viewerOf(c);
    const params = c.req.param();
    if (!Object.values(params).every((value) => value !== undefined && isSafeId(value))) {
      throw imageNotFound();
    }
    const imageRef = ref(c);
    const target: ImageTarget = "userId" in imageRef ? { avatarOfUser: imageRef.userId } : "collectionId" in imageRef ? { collectionId: imageRef.collectionId } : { recipeId: imageRef.recipeId };
    // Only what a visitor may load right now goes into shared caches
    const open = canReadImage(ctx, null, target);
    return sendImage(ctx, c, imageRef, canReadImage(ctx, viewer, target), open);
  };
}

export function getCover(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "cover", recipeId: pathParam(c, "id") }));
}

export function getCoverThumb(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "cover-thumb", recipeId: pathParam(c, "id") }));
}

export function getStepPicture(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "step", recipeId: pathParam(c, "id"), stepId: pathParam(c, "stepId") }));
}

export function getAvatar(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "avatar", userId: pathParam(c, "userId") }));
}

export function getCollectionCover(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "collection-cover", collectionId: pathParam(c, "id") }));
}

export function getCollectionCoverThumb(ctx: AppContext) {
  return serve(ctx, (c) => ({ kind: "collection-cover-thumb", collectionId: pathParam(c, "id") }));
}
