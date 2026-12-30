import type { Tx } from "../../db/connection";
import type { MealPlanRow } from "../../db/schema";
import type { BundleLookups, BundleMealPlan } from "../imports/fromFile/bundle";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import { mealSlots } from "@risu/shared/category";
import { eq } from "drizzle-orm";
import { mealPlanEntries, mealPlanRules, mealPlans, mealPlanSlots } from "../../db/schema";
import { ownedBy } from "../households/activeOwner";
import { refOf } from "../recipes/recipeRef";
import { keepCopy } from "./plannedCopies";

const isMealSlot = (key: string | null): key is (typeof mealSlots)[number] => key !== null && (mealSlots as readonly string[]).includes(key);

/** A new one has no slots or rules; those come from the file */
function personalPlan(tx: Tx, userId: string): MealPlanRow {
  const owner = { ownerType: "user", ownerId: userId } as const;
  return tx.select().from(mealPlans).where(ownedBy(mealPlans, owner)).get() ?? tx.insert(mealPlans).values(owner).returning().get();
}

/** Returns the plan and its entry count */
export function replacePlan(tx: Tx, userId: string, plan: BundleMealPlan, lookups: BundleLookups): { row: MealPlanRow; entries: number } {
  const row = personalPlan(tx, userId);
  // Slots go first: their entries go with them
  tx.delete(mealPlanSlots).where(eq(mealPlanSlots.planId, row.id)).run();
  tx.delete(mealPlanRules).where(eq(mealPlanRules.planId, row.id)).run();
  tx.update(mealPlans).set({ fillDays: plan.fillDays, useUpIngredients: plan.useUpIngredients }).where(eq(mealPlans.id, row.id)).run();
  const slotIds = new Map<string, string>();
  for (const [position, slot] of plan.slots.entries()) {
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
      diet: rule.diet,
      avoids: rule.avoids,
      ignoreDietaryNeeds: rule.ignoreDietaryNeeds,
      includeDiscover: rule.includeDiscover,
      createdBy: userId,
      position,
    }).run();
  }
  const copyIds = new Map<string, string>();
  const copyIdOf = (outside: OutsideRecipe): string => {
    const ref = refOf(outside.recipe.id, outside.server.key);
    const id = copyIds.get(ref) ?? keepCopy(tx, row.id, outside);
    copyIds.set(ref, id);
    return id;
  };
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
    const plannedRecipeId = !recipeId && entry.outside ? copyIdOf(entry.outside) : null;
    tx.insert(mealPlanEntries).values({ planId: row.id, date: entry.date, slotId, recipeId, plannedRecipeId, title: entry.title, servings: recipeId || plannedRecipeId ? entry.servings : null, note: entry.note, sourceType: entry.sourceType, ruleName: entry.ruleName, addedBy: userId }).run();
    entries++;
  }
  return { row, entries };
}
