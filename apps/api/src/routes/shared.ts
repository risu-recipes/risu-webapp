import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getSharedCover, getSharedCoverThumb, getSharedRecipe, getSharedStepPicture } from "../controllers/shareLinksController";
import { limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

export function sharedRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    // A leaked link must not end up in search results
    .use("*", async (c, next) => {
      c.header("X-Robots-Tag", "noindex");
      await next();
    })
    .get("/:token", limitRequests(ctx, "shared-recipe", rateLimits.sharedRecipe), getSharedRecipe(ctx))
    .use("/:token/images/*", limitRequests(ctx, "shared-image", rateLimits.sharedImage))
    .get("/:token/images/cover", getSharedCover(ctx))
    .get("/:token/images/cover-thumb", getSharedCoverThumb(ctx))
    .get("/:token/images/steps/:stepId", getSharedStepPicture(ctx));
}
