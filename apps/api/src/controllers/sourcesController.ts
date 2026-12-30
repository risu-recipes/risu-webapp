import type { Context } from "hono";
import type { AppContext } from "../context";
import { currentUser } from "../lib/auth/permissions";
import { passPicture } from "../lib/http/passPicture";
import { pathParam } from "../lib/http/pathParam";
import { copySourceRecipe, openSourceRecipe, sourcePicture } from "../lib/sources/sourceRecipes";
import { shownSources } from "../lib/sources/sources";

const recipeOf = (c: Context) => [pathParam(c, "key"), pathParam(c, "id")] as const;

export function getSources(ctx: AppContext) {
  return (c: Context) => c.json({ items: shownSources(ctx) });
}

export function getSourceRecipe(ctx: AppContext) {
  return (c: Context) => {
    c.header("Cache-Control", "private, no-store");
    return c.json(openSourceRecipe(ctx, currentUser(c), ...recipeOf(c)));
  };
}

export function postSourceCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await copySourceRecipe(ctx, currentUser(c), ...recipeOf(c)), 201);
}

const pictureFrom = (ctx: AppContext, picture: (c: Context) => string) => async (c: Context) => passPicture(c, await sourcePicture(ctx, ...recipeOf(c), picture(c)));

export const getSourceCover = (ctx: AppContext) => pictureFrom(ctx, () => "cover");
export const getSourceCoverThumb = (ctx: AppContext) => pictureFrom(ctx, () => "cover-thumb");
export const getSourceStepPicture = (ctx: AppContext) => pictureFrom(ctx, (c) => `steps/${pathParam(c, "stepId")}`);
