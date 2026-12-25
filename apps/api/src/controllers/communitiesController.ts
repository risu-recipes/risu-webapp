import type { Context } from "hono";
import type { AppContext } from "../context";
import { communityReportSchema } from "@risu/shared/community";
import { currentUser } from "../lib/auth/permissions";
import { communityNames, communityPicture, copyCommunityRecipe, openCommunityRecipe, reportCommunityRecipe } from "../lib/communities/communityRecipes";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

const recipeOf = (c: Context) => [pathParam(c, "key"), pathParam(c, "id")] as const;

export function getCommunities(ctx: AppContext) {
  return (c: Context) => c.json({ items: communityNames(ctx) });
}

export function getCommunityRecipe(ctx: AppContext) {
  return async (c: Context) => {
    const recipe = await openCommunityRecipe(ctx, currentUser(c), ...recipeOf(c));
    c.header("Cache-Control", "private, no-store");
    return c.json(recipe);
  };
}

/** Passes the picture through: the other server never sees who looks at it, and this one keeps nothing. The browser may, as for our own (the address changes with the picture) */
function passPicture(ctx: AppContext, picture: (c: Context) => string) {
  return async (c: Context) => {
    const { contentType, body } = await communityPicture(ctx, ...recipeOf(c), picture(c));
    return c.body(body, 200, { "Content-Type": contentType, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
  };
}

export const getCommunityCover = (ctx: AppContext) => passPicture(ctx, () => "cover");
export const getCommunityCoverThumb = (ctx: AppContext) => passPicture(ctx, () => "cover-thumb");
export const getCommunityStepPicture = (ctx: AppContext) => passPicture(ctx, (c) => `steps/${encodeURIComponent(pathParam(c, "stepId"))}`);

export function postCommunityCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await copyCommunityRecipe(ctx, currentUser(c), ...recipeOf(c)), 201);
}

export function postCommunityReport(ctx: AppContext) {
  return async (c: Context) => {
    await reportCommunityRecipe(ctx, currentUser(c), ...recipeOf(c), communityReportSchema.parse(await parseJsonBody(c)));
    return c.body(null, 204);
  };
}
