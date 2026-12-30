import type { ExportedCollection, ExportedMealPlan, ExportedRating } from "@risu/shared/export";
import type { Db } from "../../db/connection";
import { and, asc, eq } from "drizzle-orm";
import { collectionRecipes, collections, mealPlanEntries, mealPlanRules, mealPlans, mealPlanSlots, recipeRatings } from "../../db/schema";
import { ownedBy } from "../households/activeOwner";

type ExportedCover = Pick<ExportedCollection, "coverFile" | "coverPosition">;

/** Entries are ids, so others' content is not included; `coverOf` gives the zip path or null */
export function exportCollections(db: Db, userId: string, coverOf: (collectionId: string) => ExportedCover): ExportedCollection[] {
  return db
    .select()
    .from(collections)
    .where(eq(collections.ownerId, userId))
    .orderBy(asc(collections.createdAt), asc(collections.id))
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      visibility: row.visibility,
      createdAt: row.createdAt.toISOString(),
      recipeIds: db
        .select({ recipeId: collectionRecipes.recipeId })
        .from(collectionRecipes)
        .where(eq(collectionRecipes.collectionId, row.id))
        .orderBy(asc(collectionRecipes.position))
        .all()
        .map((entry) => entry.recipeId),
      ...coverOf(row.id),
    }));
}

export function exportRatings(db: Db, userId: string): ExportedRating[] {
  return db
    .select()
    .from(recipeRatings)
    .where(eq(recipeRatings.userId, userId))
    .orderBy(asc(recipeRatings.updatedAt), asc(recipeRatings.recipeId))
    .all()
    .map((row) => ({ recipeId: row.recipeId, stars: row.stars, updatedAt: row.updatedAt.toISOString() }));
}

/** The own plan (untouched while in a household); emptied slots are skipped */
export function exportMealPlan(db: Db, userId: string): ExportedMealPlan | null {
  const plan = db
    .select()
    .from(mealPlans)
    .where(ownedBy(mealPlans, { ownerType: "user", ownerId: userId }))
    .get();
  if (!plan) {
    return null;
  }
  return {
    fillDays: plan.fillDays,
    useUpIngredients: plan.useUpIngredients,
    slots: db
      .select()
      .from(mealPlanSlots)
      .where(eq(mealPlanSlots.planId, plan.id))
      .orderBy(asc(mealPlanSlots.position))
      .all()
      .map((slot) => ({ id: slot.id, name: slot.name, key: slot.key, position: slot.position })),
    rules: db
      .select()
      .from(mealPlanRules)
      .where(eq(mealPlanRules.planId, plan.id))
      .orderBy(asc(mealPlanRules.position))
      .all()
      .map((rule) => ({
        id: rule.id,
        name: rule.name,
        slotIds: rule.slotIds,
        weekdays: rule.weekdays,
        categoryIds: rule.categoryIds,
        labelId: rule.labelId,
        labelScope: rule.labelScope,
        maxTotalMinutes: rule.maxTotalMinutes,
        maxDifficulty: rule.maxDifficulty,
        noRepeatDays: rule.noRepeatDays,
        notCookedDays: rule.notCookedDays,
        diet: rule.diet,
        avoids: rule.avoids,
        ignoreDietaryNeeds: rule.ignoreDietaryNeeds,
      })),
    entries: db
      .select()
      .from(mealPlanEntries)
      .where(and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.cleared, false)))
      .orderBy(asc(mealPlanEntries.date), asc(mealPlanEntries.slotId))
      .all()
      .map((entry) => ({
        date: entry.date,
        slotId: entry.slotId,
        title: entry.title,
        recipeId: entry.recipeId,
        servings: entry.servings,
        note: entry.note,
        source: { type: entry.sourceType, ruleName: entry.ruleName },
      })),
  };
}
