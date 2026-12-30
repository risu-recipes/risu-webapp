import type { addRecipeSchema, manualItemPatchSchema, manualItemSchema, ShoppingList, ShoppingRemoval, ShoppingRemoved, StoredShoppingGroup, StoredShoppingItem } from "@risu/shared/shopping";
import type { SQL } from "drizzle-orm";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Reader, Tx } from "../../db/connection";
import type { RecipeRow, ShoppingListItemRow, ShoppingListRecipeRow } from "../../db/schema";
import type { StoredShoppingList } from "./listFoods";
import { maxMultiplier } from "@risu/shared/shopping";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { recipes, shoppingListItems, shoppingListRecipes, shoppingLists } from "../../db/schema";
import { householdOfOwner } from "../households/activeOwner";
import { CodedHttpException } from "../http/errors";
import { readerFor } from "../permissions/reader";
import { isOutsideRef } from "../recipes/recipeRef";
import { readableRow } from "../recipes/recipeRows";
import { activeListFor } from "./activeList";
import { withFoods } from "./listFoods";
import { publishShoppingChanged } from "./shoppingEvents";

const notFound = (what: string) => new CodedHttpException(404, "not_found", `${what} not found`);

function toItem(row: ShoppingListItemRow): StoredShoppingItem {
  const { listId: _listId, ...item } = row;
  return item;
}

function toGroup(row: ShoppingListRecipeRow, items: ShoppingListItemRow[]): StoredShoppingGroup {
  const { listId: _listId, addedAt, planEntryIds: _planEntryIds, ...group } = row;
  return { ...group, addedAt: addedAt.toISOString(), items: items.filter((item) => item.listRecipeId === row.id).map(toItem) };
}

/** As stored (used by the data export); `withFoods` adds the foods */
export function readList(db: Reader, listId: string): StoredShoppingList {
  const list = db.select().from(shoppingLists).where(eq(shoppingLists.id, listId)).get()!;
  const groups = db.select().from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).orderBy(asc(shoppingListRecipes.position)).all();
  const items = db.select().from(shoppingListItems).where(eq(shoppingListItems.listId, listId)).orderBy(asc(shoppingListItems.position)).all();
  return {
    id: list.id,
    version: list.version,
    household: householdOfOwner(db, list) ?? null,
    recipes: groups.map((group) => toGroup(group, items)),
    manual: items.filter((item) => item.listRecipeId === null).map(toItem),
  };
}

/** The meal plan entries already counted on the list, by `refOf` the recipe */
export function countedEntryIds(ctx: ServiceCtx, userId: string): Map<string, Set<string>> {
  const groups = ctx.db.select().from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, activeListFor(ctx, userId).id)).all();
  return new Map(groups.flatMap(({ recipeId, outsideRef, planEntryIds }) => (recipeId || outsideRef ? [[(recipeId ?? outsideRef)!, new Set(planEntryIds)] as const] : [])));
}

export function getShoppingList(ctx: ServiceCtx, userId: string): ShoppingList {
  return withFoods(ctx, userId, readList(ctx.db, activeListFor(ctx, userId).id));
}

export function change<T>(ctx: ServiceCtx, userId: string, run: (tx: Tx, listId: string) => T): { list: ShoppingList; result: T } {
  const row = activeListFor(ctx, userId);
  const result = ctx.db.transaction((tx) => {
    const value = run(tx, row.id);
    tx.update(shoppingLists)
      .set({ version: sql`${shoppingLists.version} + 1` })
      .where(eq(shoppingLists.id, row.id))
      .run();
    return value;
  });
  const list = withFoods(ctx, userId, readList(ctx.db, row.id));
  publishShoppingChanged(ctx, row, list.version);
  return { list, result };
}

const nextPosition = (tx: Tx, table: typeof shoppingListRecipes | typeof shoppingListItems, listId: string, extra?: SQL): number => {
  const row = tx
    .select({ max: sql<number | null>`max(${table.position})` })
    .from(table)
    .where(extra ? and(eq(table.listId, listId), extra) : eq(table.listId, listId))
    .get();
  return (row?.max ?? -1) + 1;
};

function removedOf(tx: Tx, listId: string, groupIds: string[], itemIds: string[]): ShoppingRemoved {
  const groups = tx.select().from(shoppingListRecipes).where(and(eq(shoppingListRecipes.listId, listId), inArray(shoppingListRecipes.id, groupIds))).all();
  const items = tx.select().from(shoppingListItems).where(eq(shoppingListItems.listId, listId)).orderBy(asc(shoppingListItems.position)).all();
  const loose = items.filter((item) => itemIds.includes(item.id) && !groupIds.includes(item.listRecipeId ?? ""));
  return {
    recipes: groups.map((group) => ({ ...toGroup(group, items), planEntryIds: group.planEntryIds })).sort((a, b) => a.position - b.position),
    items: loose.map(toItem),
  };
}

function removeAndReport(ctx: ServiceCtx, userId: string, pick: (tx: Tx, listId: string) => { groupIds: string[]; itemIds: string[] }): ShoppingRemoval {
  const { list, result } = change(ctx, userId, (tx, listId) => {
    const { groupIds, itemIds } = pick(tx, listId);
    const removed = removedOf(tx, listId, groupIds, itemIds);
    tx.delete(shoppingListItems).where(inArray(shoppingListItems.id, itemIds)).run();
    tx.delete(shoppingListRecipes).where(inArray(shoppingListRecipes.id, groupIds)).run();
    return removed;
  });
  return { list, removed: result };
}

/** A row without a name is nothing to buy */
export function buyableIngredients(recipe: Pick<RecipeRow, "ingredientCategories">) {
  return recipe.ingredientCategories.flatMap((group) => group.ingredients).filter((ingredient) => ingredient.name.trim() !== "");
}

type Ingredient = ReturnType<typeof buyableIngredients>[number];

export function insertLines(tx: Tx, listId: string, groupId: string, ingredients: readonly Ingredient[], start: number): string[] {
  if (ingredients.length === 0) {
    return [];
  }
  return tx
    .insert(shoppingListItems)
    .values(
      ingredients.map((ingredient, index) => ({
        listId,
        listRecipeId: groupId,
        ingredientId: ingredient.id,
        name: ingredient.name,
        // 0 means "to taste" in recipes
        amount: ingredient.amount > 0 ? ingredient.amount : null,
        unit: ingredient.unit,
        scales: ingredient.scales ?? true,
        checked: false,
        position: start + index,
      }))
    )
    .returning({ id: shoppingListItems.id })
    .all()
    .map((row) => row.id);
}

/** `id` is a `refOf`, so a recipe from elsewhere can be listed too */
export type ListedRecipe = Pick<RecipeRow, "id" | "title" | "amountsTo" | "ingredientCategories">;

const groupOf = (listId: string, { id }: ListedRecipe) => and(eq(shoppingListRecipes.listId, listId), eq(isOutsideRef(id) ? shoppingListRecipes.outsideRef : shoppingListRecipes.recipeId, id));

const groupColumnsOf = ({ id, title, amountsTo }: ListedRecipe) => ({ ...(isOutsideRef(id) ? { outsideRef: id } : { recipeId: id }), recipeTitle: title, amountsTo });

/** Replaces the recipe's group. Keeps its counted plan entries, so those days are not added twice. */
export function putRecipeGroup(tx: Tx, listId: string, recipe: ListedRecipe, amountMultiplier: number, planEntryIds: string[] = []): string {
  const replaced = tx
    .delete(shoppingListRecipes)
    .where(groupOf(listId, recipe))
    .returning({ planEntryIds: shoppingListRecipes.planEntryIds })
    .all();
  const counted = [...new Set([...replaced.flatMap((group) => group.planEntryIds), ...planEntryIds])];
  const group = tx
    .insert(shoppingListRecipes)
    .values({ listId, ...groupColumnsOf(recipe), amountMultiplier, planEntryIds: counted, position: nextPosition(tx, shoppingListRecipes, listId) })
    .returning()
    .get();
  insertLines(tx, listId, group.id, buyableIngredients(recipe), 0);
  return group.id;
}

export function linesMissingFrom(tx: Tx, groupId: string, ingredients: readonly Ingredient[]): { missing: Ingredient[]; start: number } {
  const items = tx.select({ ingredientId: shoppingListItems.ingredientId, position: shoppingListItems.position }).from(shoppingListItems).where(eq(shoppingListItems.listRecipeId, groupId)).all();
  const present = new Set(items.map((item) => item.ingredientId));
  return { missing: ingredients.filter((ingredient) => !present.has(ingredient.id)), start: Math.max(-1, ...items.map((item) => item.position)) + 1 };
}

/**
 * Existing groups keep ticks, servings and plan entries; new ones are marked partial so a full add completes
 * them.
 */
function putRecipeLines(tx: Tx, listId: string, recipe: ListedRecipe, amountMultiplier: number, ingredientIds: readonly string[]): void {
  const all = buyableIngredients(recipe);
  const wanted = all.filter((ingredient) => ingredientIds.includes(ingredient.id));
  const group = tx.select().from(shoppingListRecipes).where(groupOf(listId, recipe)).get();
  if (!group) {
    const created = tx
      .insert(shoppingListRecipes)
      .values({ listId, ...groupColumnsOf(recipe), amountMultiplier, partial: wanted.length < all.length, position: nextPosition(tx, shoppingListRecipes, listId) })
      .returning()
      .get();
    insertLines(tx, listId, created.id, wanted, 0);
    return;
  }
  const { missing, start } = linesMissingFrom(tx, group.id, wanted);
  insertLines(tx, listId, group.id, missing, start);
  if (group.partial && linesMissingFrom(tx, group.id, all).missing.length === 0) {
    tx.update(shoppingListRecipes).set({ partial: false }).where(eq(shoppingListRecipes.id, group.id)).run();
  }
}

/** Re-adding replaces the entry; unknown `ingredientIds` are refused before any change. */
export function addRecipe(ctx: ServiceCtx, userId: string, input: z.output<typeof addRecipeSchema>): ShoppingList {
  const recipe = readableRow(ctx, { id: userId }, input.recipeId);
  const { ingredientIds } = input;
  if (ingredientIds) {
    const lines = new Set(buyableIngredients(recipe).map((ingredient) => ingredient.id));
    if (!ingredientIds.every((id) => lines.has(id))) {
      throw new CodedHttpException(400, "validation_failed", "Unknown ingredient");
    }
    return change(ctx, userId, (tx, listId) => putRecipeLines(tx, listId, recipe, input.amountMultiplier, ingredientIds)).list;
  }
  return change(ctx, userId, (tx, listId) => putRecipeGroup(tx, listId, recipe, input.amountMultiplier)).list;
}

/**
 * Raises the multiplier and unticks the items that scale, as more of them is needed. A multiplier of 0 only
 * records the plan entries. False when the recipe is not on the list
 */
function growRecipeGroup(tx: Tx, listId: string, recipe: ListedRecipe, amountMultiplier: number, planEntryIds: string[]): boolean {
  const group = tx.select().from(shoppingListRecipes).where(groupOf(listId, recipe)).get();
  if (!group) {
    return false;
  }
  if (group.partial) {
    const { missing, start } = linesMissingFrom(tx, group.id, buyableIngredients(recipe));
    insertLines(tx, listId, group.id, missing, start);
  }
  tx.update(shoppingListRecipes).set({ planEntryIds: [...new Set([...group.planEntryIds, ...planEntryIds])], partial: false }).where(eq(shoppingListRecipes.id, group.id)).run();
  if (amountMultiplier > 0) {
    tx.update(shoppingListRecipes).set({ amountMultiplier: Math.min(maxMultiplier, group.amountMultiplier + amountMultiplier) }).where(eq(shoppingListRecipes.id, group.id)).run();
    tx.update(shoppingListItems).set({ checked: false }).where(and(eq(shoppingListItems.listRecipeId, group.id), eq(shoppingListItems.scales, true))).run();
  }
  return true;
}

/**
 * One version and event; caller checks read access. `merge` adds servings; multiplier 0 only records plan
 * entries.
 */
export function addRecipes(ctx: ServiceCtx, userId: string, items: { recipe: ListedRecipe; amountMultiplier: number; planEntryIds?: string[] }[], options: { merge?: boolean } = {}): ShoppingList {
  return change(ctx, userId, (tx, listId) => {
    for (const item of items) {
      const merged = options.merge && growRecipeGroup(tx, listId, item.recipe, item.amountMultiplier, item.planEntryIds ?? []);
      if (!merged && item.amountMultiplier > 0) {
        putRecipeGroup(tx, listId, item.recipe, item.amountMultiplier, item.planEntryIds);
      }
    }
  }).list;
}

export function setRecipeServings(ctx: ServiceCtx, userId: string, groupId: string, amountMultiplier: number): ShoppingList {
  return change(ctx, userId, (tx, listId) => {
    const updated = tx
      .update(shoppingListRecipes)
      .set({ amountMultiplier })
      .where(and(eq(shoppingListRecipes.id, groupId), eq(shoppingListRecipes.listId, listId)))
      .returning({ id: shoppingListRecipes.id })
      .all();
    if (updated.length === 0) {
      throw notFound("Recipe on the list");
    }
  }).list;
}

export function removeRecipe(ctx: ServiceCtx, userId: string, groupId: string): ShoppingRemoval {
  return removeAndReport(ctx, userId, (tx, listId) => {
    if (!tx.select().from(shoppingListRecipes).where(and(eq(shoppingListRecipes.id, groupId), eq(shoppingListRecipes.listId, listId))).get()) {
      throw notFound("Recipe on the list");
    }
    return { groupIds: [groupId], itemIds: [] };
  });
}

export function addManualItem(ctx: ServiceCtx, userId: string, input: z.output<typeof manualItemSchema>): ShoppingList {
  return addManualItems(ctx, userId, [input]);
}

/** One version and live event */
export function addManualItems(ctx: ServiceCtx, userId: string, inputs: z.output<typeof manualItemSchema>[]): ShoppingList {
  return change(ctx, userId, (tx, listId) => {
    const first = nextPosition(tx, shoppingListItems, listId, sql`${shoppingListItems.listRecipeId} is null`);
    tx.insert(shoppingListItems)
      .values(inputs.map((input, index) => ({ listId, listRecipeId: null, ingredientId: null, ...input, scales: false, checked: false, position: first + index })))
      .run();
  }).list;
}

function findItem(tx: Tx, listId: string, itemId: string): ShoppingListItemRow {
  const item = tx.select().from(shoppingListItems).where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.listId, listId))).get();
  if (!item) {
    throw notFound("Item");
  }
  return item;
}

/** Only manual items can be edited: the others are a snapshot of a recipe */
export function editManualItem(ctx: ServiceCtx, userId: string, itemId: string, patch: z.output<typeof manualItemPatchSchema>): ShoppingList {
  return change(ctx, userId, (tx, listId) => {
    if (findItem(tx, listId, itemId).listRecipeId !== null) {
      throw new CodedHttpException(400, "validation_failed", "Only items you added yourself can be edited");
    }
    tx.update(shoppingListItems).set(patch).where(eq(shoppingListItems.id, itemId)).run();
  }).list;
}

/** The last item takes its recipe off too */
export function deleteItem(ctx: ServiceCtx, userId: string, itemId: string): ShoppingRemoval {
  return removeAndReport(ctx, userId, (tx, listId) => {
    const item = findItem(tx, listId, itemId);
    const siblings = item.listRecipeId ? tx.select({ id: shoppingListItems.id }).from(shoppingListItems).where(eq(shoppingListItems.listRecipeId, item.listRecipeId)).all() : [];
    return { groupIds: item.listRecipeId && siblings.length === 1 ? [item.listRecipeId] : [], itemIds: [itemId] };
  });
}

/** Skips missing items, as another member may have just deleted one; `result` counts the found ones */
export function checkItems(ctx: ServiceCtx, userId: string, ids: string[], checked: boolean): { list: ShoppingList; result: number } {
  return change(ctx, userId, (tx, listId) =>
    tx
      .update(shoppingListItems)
      .set({ checked })
      .where(and(eq(shoppingListItems.listId, listId), inArray(shoppingListItems.id, ids)))
      .returning({ id: shoppingListItems.id })
      .all()
      .length);
}

/** Recipes left without open items go too */
export function clearChecked(ctx: ServiceCtx, userId: string): ShoppingRemoval {
  return removeAndReport(ctx, userId, (tx, listId) => {
    const items = tx.select().from(shoppingListItems).where(eq(shoppingListItems.listId, listId)).all();
    const groups = tx.select({ id: shoppingListRecipes.id }).from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).all();
    const groupIds = groups.filter((group) => items.every((item) => item.listRecipeId !== group.id || item.checked)).map((group) => group.id);
    return { groupIds, itemIds: items.filter((item) => item.checked).map((item) => item.id) };
  });
}

export function clearAll(ctx: ServiceCtx, userId: string): ShoppingRemoval {
  return removeAndReport(ctx, userId, (tx, listId) => ({
    groupIds: tx.select({ id: shoppingListRecipes.id }).from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).all().map((row) => row.id),
    itemIds: tx.select({ id: shoppingListItems.id }).from(shoppingListItems).where(eq(shoppingListItems.listId, listId)).all().map((row) => row.id),
  }));
}

/** Undo with the same ids. Idempotent; what no longer fits is left out. */
export function restoreRemoved(ctx: ServiceCtx, userId: string, removed: ShoppingRemoved): ShoppingList {
  const canRead = readerFor(ctx, { id: userId });
  return change(ctx, userId, (tx, listId) => {
    const onList = new Set(tx.select({ recipeId: shoppingListRecipes.recipeId, outsideRef: shoppingListRecipes.outsideRef }).from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).all().map((row) => row.recipeId ?? row.outsideRef));
    for (const group of removed.recipes) {
      const ref = group.recipeId ?? group.outsideRef;
      if (ref && onList.has(ref)) {
        continue;
      }
      // Client payload: link only a recipe the user may read
      const recipe = group.recipeId === null ? undefined : tx.select({ ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(eq(recipes.id, group.recipeId)).get();
      const { items: _items, addedAt, ...fields } = group;
      tx.insert(shoppingListRecipes)
        .values({ ...fields, recipeId: recipe && canRead(recipe) ? group.recipeId : null, listId, addedAt: new Date(addedAt) })
        .onConflictDoNothing()
        .run();
    }
    const groupIds = new Set(tx.select({ id: shoppingListRecipes.id }).from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).all().map((row) => row.id));
    const items = [...removed.recipes.flatMap((group) => group.items.map((item) => ({ ...item, listRecipeId: group.id }))), ...removed.items];
    for (const item of items) {
      if (item.listRecipeId === null || groupIds.has(item.listRecipeId)) {
        tx.insert(shoppingListItems)
          .values({ ...item, listId })
          .onConflictDoNothing()
          .run();
      }
    }
  }).list;
}
