import type { Context } from "hono";
import type { AppContext } from "../context";
import { batchCollectionsSchema, batchLinksSchema, batchRecipesSchema, batchVisibilitySchema } from "@risu/shared/recipeBatch";
import { currentUser } from "../lib/auth/permissions";
import { batchCollections } from "../lib/collections/batchCollections";
import { parseJsonBody } from "../lib/http/parseBody";
import { batchCategories } from "../lib/recipes/batch/batchCategories";
import { batchDelete } from "../lib/recipes/batch/batchDelete";
import { batchLabels } from "../lib/recipes/batch/batchLabels";
import { batchVisibility } from "../lib/recipes/batch/batchVisibility";
import { readableRows } from "../lib/recipes/recipeRows";
import { toManyRecipes } from "../lib/recipes/recipeView";

/** A POST that changes nothing: the ids of a whole library do not fit into an address */
export function postBatchRead(ctx: AppContext) {
  return async (c: Context) => {
    const viewer = currentUser(c);
    const { recipeIds } = batchRecipesSchema.parse(await parseJsonBody(c));
    return c.json({ items: toManyRecipes(ctx, viewer, readableRows(ctx, viewer, recipeIds)) });
  };
}

export function postBatchLabels(ctx: AppContext) {
  return async (c: Context) => c.json(batchLabels(ctx, currentUser(c), batchLinksSchema.parse(await parseJsonBody(c))));
}

export function postBatchCategories(ctx: AppContext) {
  return async (c: Context) => c.json(batchCategories(ctx, currentUser(c), batchLinksSchema.parse(await parseJsonBody(c))));
}

export function postBatchCollections(ctx: AppContext) {
  return async (c: Context) => c.json(batchCollections(ctx, currentUser(c), batchCollectionsSchema.parse(await parseJsonBody(c))));
}

export function postBatchVisibility(ctx: AppContext) {
  return async (c: Context) => c.json(batchVisibility(ctx, currentUser(c), batchVisibilitySchema.parse(await parseJsonBody(c))));
}

export function postBatchDelete(ctx: AppContext) {
  return async (c: Context) => c.json(await batchDelete(ctx, currentUser(c), batchRecipesSchema.parse(await parseJsonBody(c)).recipeIds));
}
