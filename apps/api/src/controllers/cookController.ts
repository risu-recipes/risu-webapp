import type { Context } from "hono";
import type { AppContext } from "../context";
import { cookQuerySchema, similarQuerySchema } from "@risu/shared/cook";
import { staplesInputSchema } from "@risu/shared/foods/pantry";
import { currentUser } from "../lib/auth/permissions";
import { cookResults, cookSuggestions } from "../lib/cook/cookResults";
import { similarRecipes } from "../lib/cook/similarRecipes";
import { setStaples, staplesOf } from "../lib/foods/staples";
import { parseJsonBody } from "../lib/http/parseBody";
import { viewerOf } from "../lib/recipes/permissions";

export function getCookResults(ctx: AppContext) {
  return (c: Context) => c.json(cookResults(ctx, currentUser(c), cookQuerySchema.parse(c.req.query())));
}

export function getCookSuggestions(ctx: AppContext) {
  return (c: Context) => c.json(cookSuggestions(ctx, currentUser(c)));
}

/** Open to visitors while the admin allows public content (checked by similarRecipes) */
export function getSimilarRecipes(ctx: AppContext) {
  return (c: Context) => c.json(similarRecipes(ctx, viewerOf(c), similarQuerySchema.parse(c.req.query())));
}

export function getStaples(ctx: AppContext) {
  return (c: Context) => c.json(staplesOf(ctx, currentUser(c).id));
}

export function putStaples(ctx: AppContext) {
  return async (c: Context) => c.json(setStaples(ctx, currentUser(c).id, staplesInputSchema.parse(await parseJsonBody(c)).foodIds));
}
