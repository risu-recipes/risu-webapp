import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCommunities, getCommunityCover, getCommunityCoverThumb, getCommunityRecipe, getCommunityStepPicture, postCommunityCopy, postCommunityReport } from "../controllers/communitiesController";
import { requireUser } from "../lib/auth/permissions";

/** Recipes of other servers. Only for signed-in people: the others share with them, not with everybody on the internet */
export function communityRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getCommunities(ctx))
    .get("/servers/:key/recipes/:id", getCommunityRecipe(ctx))
    .post("/servers/:key/recipes/:id/copy", postCommunityCopy(ctx))
    .post("/servers/:key/recipes/:id/report", postCommunityReport(ctx))
    .get("/servers/:key/recipes/:id/images/cover", getCommunityCover(ctx))
    .get("/servers/:key/recipes/:id/images/cover-thumb", getCommunityCoverThumb(ctx))
    .get("/servers/:key/recipes/:id/images/steps/:stepId", getCommunityStepPicture(ctx));
}
