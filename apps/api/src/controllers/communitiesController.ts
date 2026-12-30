import type { Context } from "hono";
import type { AppContext } from "../context";
import { communityReportSchema } from "@risu/shared/community";
import { currentUser } from "../lib/auth/permissions";
import { communityNames, communityPicture, copyCommunityRecipe, openCommunityRecipe, reportCommunityRecipe } from "../lib/communities/communityRecipes";
import { parseJsonBody } from "../lib/http/parseBody";
import { passPicture } from "../lib/http/passPicture";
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

const pictureFrom = (ctx: AppContext, picture: (c: Context) => string) => async (c: Context) => passPicture(c, await communityPicture(ctx, ...recipeOf(c), picture(c)));

export const getCommunityCover = (ctx: AppContext) => pictureFrom(ctx, () => "cover");
export const getCommunityCoverThumb = (ctx: AppContext) => pictureFrom(ctx, () => "cover-thumb");
export const getCommunityStepPicture = (ctx: AppContext) => pictureFrom(ctx, (c) => `steps/${encodeURIComponent(pathParam(c, "stepId"))}`);

export function postCommunityCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await copyCommunityRecipe(ctx, currentUser(c), ...recipeOf(c)), 201);
}

export function postCommunityReport(ctx: AppContext) {
  return async (c: Context) => {
    await reportCommunityRecipe(ctx, currentUser(c), ...recipeOf(c), communityReportSchema.parse(await parseJsonBody(c)));
    return c.body(null, 204);
  };
}
