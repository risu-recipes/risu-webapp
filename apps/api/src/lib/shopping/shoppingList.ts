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

/** The list as it is stored (the data export reads it so); answers add the foods with `withFoods` */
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

/** The meal plan entries already counted on the list, by recipe */
export function countedEntryIds(ctx: ServiceCtx, userId: string): Map<string, Set<string>> {
  const groups = ctx.db.select().from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, activeListFor(ctx, userId).id)).all();
  return new Map(groups.flatMap((group) => (group.recipeId ? [[group.recipeId, new Set(group.planEntryIds)] as const] : [])));
}

export function getShoppingList(ctx: ServiceCtx, userId: string): ShoppingList {
  return withFoods(ctx, userId, readList(ctx.db, activeListFor(ctx, userId).id));
}

/** Runs one change in a transaction, counts the version up, tells the other devices and returns the new list */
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

/** What a removal took out: the given groups with all their items, plus the other given items */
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

/** The ingredients that go on the list: a row left without a name is nothing to buy */
export function buyableIngredients(recipe: Pick<RecipeRow, "ingredientCategories">) {
  return recipe.ingredientCategories.flatMap((group) => group.ingredients).filter((ingredient) => ingredient.name.trim() !== "");
}

type Ingredient = ReturnType<typeof buyableIngredients>[number];

/** Returns the ids of the new lines */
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

/**
 * Adds the recipe as one group with all its lines, replacing the group the same recipe already has on the list; returns
 * its id. The new group still knows the planned meals the old one counted: the servings chosen now stand for them too,
 * as when the servings are changed on the list, so adding those days again does not add the meals on top.
 */
export function putRecipeGroup(tx: Tx, listId: string, recipe: RecipeRow, amountMultiplier: number, planEntryIds: string[] = []): string {
  const replaced = tx
    .delete(shoppingListRecipes)
    .where(and(eq(shoppingListRecipes.listId, listId), eq(shoppingListRecipes.recipeId, recipe.id)))
    .returning({ planEntryIds: shoppingListRecipes.planEntryIds })
    .all();
  const counted = [...new Set([...replaced.flatMap((group) => group.planEntryIds), ...planEntryIds])];
  const group = tx
    .insert(shoppingListRecipes)
    .values({ listId, recipeId: recipe.id, recipeTitle: recipe.title, amountMultiplier, amountsTo: recipe.amountsTo, planEntryIds: counted, position: nextPosition(tx, shoppingListRecipes, listId) })
    .returning()
    .get();
  insertLines(tx, listId, group.id, buyableIngredients(recipe), 0);
  return group.id;
}

/** The lines of the recipe the group does not have yet, and the next free position in it */
export function linesMissingFrom(tx: Tx, groupId: string, ingredients: readonly Ingredient[]): { missing: Ingredient[]; start: number } {
  const items = tx.select({ ingredientId: shoppingListItems.ingredientId, position: shoppingListItems.position }).from(shoppingListItems).where(eq(shoppingListItems.listRecipeId, groupId)).all();
  const present = new Set(items.map((item) => item.ingredientId));
  return { missing: ingredients.filter((ingredient) => !present.has(ingredient.id)), start: Math.max(-1, ...items.map((item) => item.position)) + 1 };
}

/**
 * Puts only some lines of a recipe on the list ("Add 2 missing"). A group the recipe already has keeps its ticks,
 * servings and plan entries and gets the lines it lacks; otherwise a new group holds only those lines, marked partial
 * so that a later full add or merge adds the rest.
 */
function putRecipeLines(tx: Tx, listId: string, recipe: RecipeRow, amountMultiplier: number, ingredientIds: readonly string[]): void {
  const all = buyableIngredients(recipe);
  const wanted = all.filter((ingredient) => ingredientIds.includes(ingredient.id));
  const group = tx.select().from(shoppingListRecipes).where(and(eq(shoppingListRecipes.listId, listId), eq(shoppingListRecipes.recipeId, recipe.id))).get();
  if (!group) {
    const created = tx
      .insert(shoppingListRecipes)
      .values({ listId, recipeId: recipe.id, recipeTitle: recipe.title, amountMultiplier, amountsTo: recipe.amountsTo, partial: wanted.length < all.length, position: nextPosition(tx, shoppingListRecipes, listId) })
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

/**
 * Adding a recipe again replaces its entry (fresh snapshot, nothing checked), as the list did before. With
 * `ingredientIds` only those lines are added (see `putRecipeLines`); ids that are not lines of the recipe are refused
 * before anything changes.
 */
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
 * Adds the servings to the group the recipe already has: its multiplier grows and the items that scale are
 * unticked, as more of them is needed now. A partial group gets the lines it lacks first. With no servings to add
 * the group only remembers the plan entries. False when the recipe is not on the list yet.
 */
function growRecipeGroup(tx: Tx, listId: string, recipe: RecipeRow, amountMultiplier: number, planEntryIds: string[]): boolean {
  const group = tx.select().from(shoppingListRecipes).where(and(eq(shoppingListRecipes.listId, listId), eq(shoppingListRecipes.recipeId, recipe.id))).get();
  if (!group) {
    return false;
  }
  if (group.partial) {
    const { missing, start } = linesMissingFrom(tx, group.id, buyableIngredients(recipe));
    insertLines(tx, listId, group.id, missing, start);
  }
  tx.update(shoppingListRecipes).set({ planEntryIds: [...new Set([...group.planEntryIds, ...planEntryIds])], partial: false }).where(eq(shoppingListRecipes.id, group.id)).run();
  // Without servings nothing scales, so a second range has nothing to add
  if (group.amountsTo.amount > 0 && amountMultiplier > 0) {
    tx.update(shoppingListRecipes).set({ amountMultiplier: Math.min(maxMultiplier, group.amountMultiplier + amountMultiplier) }).where(eq(shoppingListRecipes.id, group.id)).run();
    tx.update(shoppingListItems).set({ checked: false }).where(and(eq(shoppingListItems.listRecipeId, group.id), eq(shoppingListItems.scales, true))).run();
  }
  return true;
}

/**
 * Several recipes in one change (one version, one live event); the caller has checked that the user may read
 * them. A recipe already on the list is replaced, or with `merge` gets the new servings added to it. A multiplier of
 * 0 adds nothing to buy: the recipe's group, if it has one, only remembers the plan entries.
 */
export function addRecipes(ctx: ServiceCtx, userId: string, items: { recipe: RecipeRow; amountMultiplier: number; planEntryIds?: string[] }[], options: { merge?: boolean } = {}): ShoppingList {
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

/** Several items in one change (one version, one live event), in the given order */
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

/** Deleting the last item of a recipe takes the recipe off the list too */
export function deleteItem(ctx: ServiceCtx, userId: string, itemId: string): ShoppingRemoval {
  return removeAndReport(ctx, userId, (tx, listId) => {
    const item = findItem(tx, listId, itemId);
    const siblings = item.listRecipeId ? tx.select({ id: shoppingListItems.id }).from(shoppingListItems).where(eq(shoppingListItems.listRecipeId, item.listRecipeId)).all() : [];
    return { groupIds: item.listRecipeId && siblings.length === 1 ? [item.listRecipeId] : [], itemIds: [itemId] };
  });
}

/** Unknown ids are skipped: another member may have deleted the item a moment ago */
export function checkItems(ctx: ServiceCtx, userId: string, ids: string[], checked: boolean): ShoppingList {
  return change(ctx, userId, (tx, listId) => {
    tx.update(shoppingListItems)
      .set({ checked })
      .where(and(eq(shoppingListItems.listId, listId), inArray(shoppingListItems.id, ids)))
      .run();
  }).list;
}

/** Checked items go; a recipe left without open items (also one that had none) goes with them */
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

/**
 * Undo: puts back what a removal returned, with the same ids. It is idempotent (ids already there are
 * skipped), so a second press changes nothing, and what no longer fits (an item of a recipe that is gone,
 * a recipe that was added again meanwhile) is left out.
 */
export function restoreRemoved(ctx: ServiceCtx, userId: string, removed: ShoppingRemoved): ShoppingList {
  const canRead = readerFor(ctx, { id: userId });
  return change(ctx, userId, (tx, listId) => {
    const onList = new Set(tx.select({ recipeId: shoppingListRecipes.recipeId }).from(shoppingListRecipes).where(eq(shoppingListRecipes.listId, listId)).all().map((row) => row.recipeId));
    for (const group of removed.recipes) {
      if (group.recipeId && onList.has(group.recipeId)) {
        continue;
      }
      // The payload comes from the client: link only a recipe the user may read, as a deleted one is not linked either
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
