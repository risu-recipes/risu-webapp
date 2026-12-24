import type { Tx } from "../../db/connection";
import type { ShoppingListRow } from "../../db/schema";
import type { BundleLookups, BundleShoppingItem, BundleShoppingList } from "../imports/fromFile/bundle";
import { maxMultiplier } from "@risu/shared/shopping";
import { eq, sql } from "drizzle-orm";
import { shoppingListItems, shoppingListRecipes, shoppingLists } from "../../db/schema";
import { listOfOwner } from "./activeList";

function itemValues(listId: string, listRecipeId: string | null, items: BundleShoppingItem[], start: number) {
  return items.map((item, index) => ({ listId, listRecipeId, ingredientId: item.ingredientId, name: item.name, amount: item.amount, unit: item.unit, scales: item.scales, checked: item.checked, position: start + index }));
}

/** Replaces the recipe groups and items of the user's own list; returns it with how many items it now has */
export function replaceList(tx: Tx, userId: string, list: BundleShoppingList, lookups: Pick<BundleLookups, "recipeIdOf">): { row: ShoppingListRow; items: number } {
  const row = listOfOwner(tx, { ownerType: "user", ownerId: userId });
  tx.delete(shoppingListItems).where(eq(shoppingListItems.listId, row.id)).run();
  tx.delete(shoppingListRecipes).where(eq(shoppingListRecipes.listId, row.id)).run();
  let items = 0;
  for (const [position, group] of list.recipes.entries()) {
    const created = tx.insert(shoppingListRecipes).values({
      listId: row.id,
      recipeId: group.recipeKey ? (lookups.recipeIdOf(group.recipeKey) ?? null) : null,
      recipeTitle: group.recipeTitle,
      amountMultiplier: Math.min(maxMultiplier, group.amountMultiplier),
      amountsTo: group.amountsTo,
      partial: group.partial,
      position,
    }).returning().get();
    if (group.items.length > 0) {
      tx.insert(shoppingListItems).values(itemValues(row.id, created.id, group.items, items)).run();
      items += group.items.length;
    }
  }
  if (list.manual.length > 0) {
    tx.insert(shoppingListItems).values(itemValues(row.id, null, list.manual, items)).run();
    items += list.manual.length;
  }
  const changed = tx.update(shoppingLists).set({ version: sql`${shoppingLists.version} + 1` }).where(eq(shoppingLists.id, row.id)).returning().get();
  return { row: changed, items };
}
