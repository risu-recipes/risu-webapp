import type { Context } from "hono";
import type { AppContext } from "../context";
import { batchShoppingSchema, shoppingAddedSchema } from "@risu/shared/recipeBatch";
import { addRecipeSchema, checkItemsSchema, manualItemPatchSchema, manualItemSchema, recipeServingsSchema, restoreSchema } from "@risu/shared/shopping";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { batchAddRecipes, undoBatchAdd } from "../lib/shopping/batchRecipes";
import { addManualItem, addRecipe, checkItems, clearAll, clearChecked, deleteItem, editManualItem, getShoppingList, removeRecipe, restoreRemoved, setRecipeServings } from "../lib/shopping/shoppingList";

export function getList(ctx: AppContext) {
  return (c: Context) => c.json(getShoppingList(ctx, currentUser(c).id));
}

export function postRecipe(ctx: AppContext) {
  return async (c: Context) => c.json(addRecipe(ctx, currentUser(c).id, addRecipeSchema.parse(await parseJsonBody(c))), 201);
}

export function postRecipeBatch(ctx: AppContext) {
  return async (c: Context) => c.json(batchAddRecipes(ctx, currentUser(c), batchShoppingSchema.parse(await parseJsonBody(c)).recipeIds), 201);
}

export function postRecipeBatchUndo(ctx: AppContext) {
  return async (c: Context) => c.json(undoBatchAdd(ctx, currentUser(c), shoppingAddedSchema.parse(await parseJsonBody(c))));
}

export function patchRecipe(ctx: AppContext) {
  return async (c: Context) => c.json(setRecipeServings(ctx, currentUser(c).id, pathParam(c, "id"), recipeServingsSchema.parse(await parseJsonBody(c)).amountMultiplier));
}

export function deleteRecipe(ctx: AppContext) {
  return (c: Context) => c.json(removeRecipe(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function postItem(ctx: AppContext) {
  return async (c: Context) => c.json(addManualItem(ctx, currentUser(c).id, manualItemSchema.parse(await parseJsonBody(c))), 201);
}

export function patchItem(ctx: AppContext) {
  return async (c: Context) => c.json(editManualItem(ctx, currentUser(c).id, pathParam(c, "id"), manualItemPatchSchema.parse(await parseJsonBody(c))));
}

export function deleteOneItem(ctx: AppContext) {
  return (c: Context) => c.json(deleteItem(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function postCheck(ctx: AppContext) {
  return async (c: Context) => {
    const { ids, checked } = checkItemsSchema.parse(await parseJsonBody(c));
    return c.json(checkItems(ctx, currentUser(c).id, ids, checked).list);
  };
}

export function postClearChecked(ctx: AppContext) {
  return (c: Context) => c.json(clearChecked(ctx, currentUser(c).id));
}

export function postClear(ctx: AppContext) {
  return (c: Context) => c.json(clearAll(ctx, currentUser(c).id));
}

export function postRestore(ctx: AppContext) {
  return async (c: Context) => c.json(restoreRemoved(ctx, currentUser(c).id, restoreSchema.parse(await parseJsonBody(c)).removed));
}
