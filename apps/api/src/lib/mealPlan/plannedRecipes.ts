import type { Reader } from "../../db/connection";
import type { PlannedRecipe } from "./planFill";
import { and, between, eq, isNotNull, or } from "drizzle-orm";
import { mealPlanEntries, plannedRecipes, recipes } from "../../db/schema";
import { originalRefOf, refOf } from "../recipes/recipeRef";

export interface PlannedEntry extends PlannedRecipe {
  entryId: string;
  slotId: string;
  original: string;
}

/** `range` is inclusive; texts and emptied slots are skipped */
export function plannedRecipesOf(db: Reader, planId: string, range?: { from: string; to: string }): PlannedEntry[] {
  return db
    .select({
      entryId: mealPlanEntries.id,
      date: mealPlanEntries.date,
      slotId: mealPlanEntries.slotId,
      recipeId: mealPlanEntries.recipeId,
      basedOnPeerKey: recipes.basedOnPeerKey,
      basedOnRecipeId: recipes.basedOnRecipeId,
      copy: { peerKey: plannedRecipes.peerKey, recipeId: plannedRecipes.recipeId },
    })
    .from(mealPlanEntries)
    .leftJoin(recipes, eq(recipes.id, mealPlanEntries.recipeId))
    .leftJoin(plannedRecipes, eq(plannedRecipes.id, mealPlanEntries.plannedRecipeId))
    .where(and(eq(mealPlanEntries.planId, planId), or(isNotNull(mealPlanEntries.recipeId), isNotNull(mealPlanEntries.plannedRecipeId)), range ? between(mealPlanEntries.date, range.from, range.to) : undefined))
    .all()
    .map(({ entryId, date, slotId, recipeId, copy, ...basedOn }) => {
      const ref = copy ? refOf(copy.recipeId, copy.peerKey) : recipeId!;
      return { entryId, date, slotId, recipeId: ref, original: copy ? ref : originalRefOf({ id: ref, ...basedOn }) };
    });
}
