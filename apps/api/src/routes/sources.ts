import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getSourceCover, getSourceCoverThumb, getSourceRecipe, getSources, getSourceStepPicture, postSourceCopy } from "../controllers/sourcesController";
import { requireUser } from "../lib/auth/permissions";

/** For signed-in people only, like recipes of other servers */
export function sourceRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getSources(ctx))
    .get("/:key/recipes/:id", getSourceRecipe(ctx))
    .post("/:key/recipes/:id/copy", postSourceCopy(ctx))
    .get("/:key/recipes/:id/images/cover", getSourceCover(ctx))
    .get("/:key/recipes/:id/images/cover-thumb", getSourceCoverThumb(ctx))
    .get("/:key/recipes/:id/images/steps/:stepId", getSourceStepPicture(ctx));
}
