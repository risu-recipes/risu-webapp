import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCommunities, getCommunityCover, getCommunityCoverThumb, getCommunityRecipe, getCommunityStepPicture, postCommunityCopy, postCommunityReport } from "../controllers/communitiesController";
import { requireUser } from "../lib/auth/permissions";

/** For signed-in people only: other servers share their recipes with them, not with the whole internet */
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
