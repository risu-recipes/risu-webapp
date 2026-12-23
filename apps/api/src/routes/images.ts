import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getAvatar, getCollectionCover, getCollectionCoverThumb, getCover, getCoverThumb, getStepPicture } from "../controllers/imagesController";

/** Images are never static files: every request goes through the permission check */
export function imageRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/recipes/:id/cover", getCover(ctx))
    .get("/recipes/:id/cover-thumb", getCoverThumb(ctx))
    .get("/recipes/:id/steps/:stepId", getStepPicture(ctx))
    .get("/avatars/:userId", getAvatar(ctx))
    .get("/collections/:id/cover", getCollectionCover(ctx))
    .get("/collections/:id/cover-thumb", getCollectionCoverThumb(ctx));
}
