import type { Context } from "hono";
import type { AppContext } from "../context";
import { currentUser } from "../lib/auth/permissions";
import { passPicture } from "../lib/http/passPicture";
import { pathParam } from "../lib/http/pathParam";
import { openPlannedCopy, plannedPicture, savePlannedCopy } from "../lib/mealPlan/plannedCopies";

export function getPlannedRecipe(ctx: AppContext) {
  return (c: Context) => {
    c.header("Cache-Control", "private, no-store");
    return c.json(openPlannedCopy(ctx, currentUser(c), pathParam(c, "id")));
  };
}

export function postPlannedCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await savePlannedCopy(ctx, currentUser(c), pathParam(c, "id")), 201);
}

const pictureFrom = (ctx: AppContext, picture: (c: Context) => string) => async (c: Context) => passPicture(c, await plannedPicture(ctx, currentUser(c), pathParam(c, "id"), picture(c)));

export const getPlannedCover = (ctx: AppContext) => pictureFrom(ctx, () => "cover");
export const getPlannedCoverThumb = (ctx: AppContext) => pictureFrom(ctx, () => "cover-thumb");
export const getPlannedStepPicture = (ctx: AppContext) => pictureFrom(ctx, (c) => `steps/${pathParam(c, "stepId")}`);
