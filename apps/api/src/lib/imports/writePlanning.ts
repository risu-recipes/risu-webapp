import type { ServiceCtx } from "../../context";
import type { BundleShoppingItem, ImportBundle } from "./bundle";
import { mealSlots } from "@risu/shared/category";
import { maxMultiplier } from "@risu/shared/shopping";
import { and, eq, sql } from "drizzle-orm";
import { mealPlanEntries, mealPlanRules, mealPlans, mealPlanSlots, shoppingListItems, shoppingListRecipes, shoppingLists } from "../../db/schema";
import { markPlanChanged } from "../mealPlan/planEvents";
import { publishShoppingChanged } from "../shopping/shoppingEvents";

export interface PlanningLookups {
  /** The new id of a recipe of the file; undefined for one that is not in it (someone else's) */
  recipeIdOf: (key: string) => string | undefined;
  categoryIdOf: (name: string) => string | undefined;
  labelIdOf: (text: string) => string | undefined;
}

type Tx = Parameters<Parameters<ServiceCtx["db"]["transaction"]>[0]>[0];

const isMealSlot = (key: string | null): key is (typeof mealSlots)[number] => key !== null && (mealSlots as readonly string[]).includes(key);

function personalPlan(tx: Tx, userId: string) {
  const find = () => tx.select().from(mealPlans).where(and(eq(mealPlans.ownerType, "user"), eq(mealPlans.ownerId, userId))).get();
  return find() ?? tx.insert(mealPlans).values({ ownerType: "user", ownerId: userId }).returning().get();
}

function personalList(tx: Tx, userId: string) {
  const find = () => tx.select().from(shoppingLists).where(and(eq(shoppingLists.ownerType, "user"), eq(shoppingLists.ownerId, userId))).get();
  return find() ?? tx.insert(shoppingLists).values({ ownerType: "user", ownerId: userId }).returning().get();
}

/** Replaces the slots, rules and entries of the user's own plan; returns how many entries it now has */
function replacePlan(tx: Tx, userId: string, plan: NonNullable<ImportBundle["mealPlan"]>, lookups: PlanningLookups): { planId: string; entries: number } {
  const row = personalPlan(tx, userId);
  // Slots go first: their entries go with them
  tx.delete(mealPlanSlots).where(eq(mealPlanSlots.planId, row.id)).run();
  tx.delete(mealPlanRules).where(eq(mealPlanRules.planId, row.id)).run();
  tx.update(mealPlans).set({ fillDays: plan.fillDays, showPastDays: plan.showPastDays, useUpIngredients: plan.useUpIngredients }).where(eq(mealPlans.id, row.id)).run();
  const slotIds = new Map<string, string>();
  const slots = [...plan.slots].sort((a, b) => a.position - b.position).slice(0, 10);
  for (const [position, slot] of slots.entries()) {
    const created = tx.insert(mealPlanSlots).values({ planId: row.id, name: slot.name, key: isMealSlot(slot.mealSlot) ? slot.mealSlot : null, position }).returning().get();
    slotIds.set(slot.key, created.id);
  }
  for (const [position, rule] of plan.rules.entries()) {
    const ruleSlots = rule.slotKeys.flatMap((key) => (slotIds.has(key) ? [slotIds.get(key)!] : []));
    if (ruleSlots.length === 0) {
      continue;
    }
    tx.insert(mealPlanRules).values({
      planId: row.id,
      name: rule.name,
      slotIds: ruleSlots,
      weekdays: rule.weekdays,
      categoryIds: rule.categoryNames.flatMap((name) => lookups.categoryIdOf(name) ?? []),
      labelId: rule.labelText ? (lookups.labelIdOf(rule.labelText) ?? null) : null,
      labelScope: rule.labelScope,
      maxTotalMinutes: rule.maxTotalMinutes,
      maxDifficulty: rule.maxDifficulty,
      noRepeatDays: rule.noRepeatDays,
      notCookedDays: rule.notCookedDays,
      createdBy: userId,
      position,
    }).run();
  }
  const seen = new Set<string>();
  let entries = 0;
  for (const entry of plan.entries) {
    const slotId = slotIds.get(entry.slotKey);
    if (!slotId || seen.has(`${entry.date} ${slotId}`)) {
      continue;
    }
    seen.add(`${entry.date} ${slotId}`);
    // Someone else's recipe stays in the plan as its title
    const recipeId = entry.recipeKey ? (lookups.recipeIdOf(entry.recipeKey) ?? null) : null;
    tx.insert(mealPlanEntries).values({ planId: row.id, date: entry.date, slotId, recipeId, title: entry.title, servings: recipeId ? entry.servings : null, note: entry.note, sourceType: entry.sourceType, ruleName: entry.ruleName, addedBy: userId }).run();
    entries++;
  }
  return { planId: row.id, entries };
}

function itemValues(listId: string, listRecipeId: string | null, items: BundleShoppingItem[], start: number) {
  return items.map((item, index) => ({ listId, listRecipeId, ingredientId: item.ingredientId, name: item.name, amount: item.amount, unit: item.unit, scales: item.scales, checked: item.checked, position: start + index }));
}

/** Replaces the recipe groups and items of the user's own list; returns how many items it now has */
function replaceList(tx: Tx, userId: string, list: NonNullable<ImportBundle["shoppingList"]>, lookups: PlanningLookups): { listId: string; items: number } {
  const row = personalList(tx, userId);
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
  tx.update(shoppingLists).set({ version: sql`${shoppingLists.version} + 1` }).where(eq(shoppingLists.id, row.id)).run();
  return { listId: row.id, items };
}

/**
 * The meal plan and shopping list of a Risu export replace the user's own (not their household's, which belongs to
 * all members). Recipes of other people stay in them by title.
 */
export function writePlanning(ctx: ServiceCtx, userId: string, bundle: ImportBundle, lookups: PlanningLookups): { planEntries: number; shoppingItems: number } {
  const result = ctx.db.transaction((tx) => ({
    plan: bundle.mealPlan ? replacePlan(tx, userId, bundle.mealPlan, lookups) : null,
    list: bundle.shoppingList ? replaceList(tx, userId, bundle.shoppingList, lookups) : null,
  }));
  if (result.plan) {
    markPlanChanged(ctx, { id: result.plan.planId, ownerType: "user", ownerId: userId });
  }
  if (result.list) {
    const list = ctx.db.select().from(shoppingLists).where(eq(shoppingLists.id, result.list.listId)).get()!;
    publishShoppingChanged(ctx, list, list.version);
  }
  return { planEntries: result.plan?.entries ?? 0, shoppingItems: result.list?.items ?? 0 };
}
