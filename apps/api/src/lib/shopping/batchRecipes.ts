import type { BatchShoppingResult, ShoppingAdded } from "@risu/shared/recipeBatch";
import type { ShoppingList } from "@risu/shared/shopping";
import type { ServiceCtx } from "../../context";
import type { Tx } from "../../db/connection";
import type { RecipeRow } from "../../db/schema";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { shoppingListItems, shoppingListRecipes } from "../../db/schema";
import { readableRows } from "../recipes/recipeRows";
import { buyableIngredients, change, insertLines, linesMissingFrom, putRecipeGroup } from "./shoppingList";

/** Puts on the list what it lacks of the recipe: all of it, the lines a partial group is missing, or nothing */
function addMissing(tx: Tx, listId: string, recipe: RecipeRow): ShoppingAdded {
  const group = tx.select().from(shoppingListRecipes).where(and(eq(shoppingListRecipes.listId, listId), eq(shoppingListRecipes.recipeId, recipe.id))).get();
  if (!group) {
    return { groupIds: [putRecipeGroup(tx, listId, recipe, 1)], itemIds: [] };
  }
  if (!group.partial) {
    return { groupIds: [], itemIds: [] };
  }
  const { missing, start } = linesMissingFrom(tx, group.id, buyableIngredients(recipe));
  tx.update(shoppingListRecipes).set({ partial: false }).where(eq(shoppingListRecipes.id, group.id)).run();
  return { groupIds: [], itemIds: insertLines(tx, listId, group.id, missing, start) };
}

/**
 * Adds many recipes in one change. Unlike adding a single one again, what is on the list already stays as it is, ticks and
 * servings included: nobody looks through a large selection for it.
 */
export function batchAddRecipes(ctx: ServiceCtx, viewer: { id: string }, recipeIds: string[]): BatchShoppingResult {
  const rows = readableRows(ctx, viewer, recipeIds);
  const { list, result } = change(ctx, viewer.id, (tx, listId) => rows.map((recipe) => addMissing(tx, listId, recipe)));
  return { list, added: { groupIds: result.flatMap((added) => added.groupIds), itemIds: result.flatMap((added) => added.itemIds) } };
}

/** Takes off the list what a batch put on it; what is gone from it by now is skipped */
export function undoBatchAdd(ctx: ServiceCtx, viewer: { id: string }, added: ShoppingAdded): ShoppingList {
  return change(ctx, viewer.id, (tx, listId) => {
    tx.delete(shoppingListRecipes).where(and(eq(shoppingListRecipes.listId, listId), inArray(shoppingListRecipes.id, added.groupIds))).run();
    const lines = tx
      .delete(shoppingListItems)
      .where(and(eq(shoppingListItems.listId, listId), isNotNull(shoppingListItems.listRecipeId), inArray(shoppingListItems.id, added.itemIds)))
      .returning({ groupId: shoppingListItems.listRecipeId })
      .all();
    const groupIds = lines.flatMap((line) => line.groupId ?? []);
    tx.update(shoppingListRecipes).set({ partial: true }).where(inArray(shoppingListRecipes.id, groupIds)).run();
  }).list;
}
