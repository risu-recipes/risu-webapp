import type { FoodContent } from "@risu/shared/foods/contents";
import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { RecipeInput } from "@risu/shared/recipe";
import type { DbCtx } from "../../context";
import type { Reader } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import type { Catalog } from "./catalog";
import { noDietaryNeeds, unsuitableContents } from "@risu/shared/foods/dietaryNeeds";
import { inArray } from "drizzle-orm";
import { dietaryNeeds } from "../../db/schema";
import { contentsOfRecipe } from "./recipeContents";

/** Callers show them only to the person and their household. Everyone asked for is in the answer, in that order */
export function dietaryNeedsOf(db: Reader, userIds: readonly string[]): Map<string, DietaryNeeds> {
  const rows = db.select().from(dietaryNeeds).where(inArray(dietaryNeeds.userId, [...userIds])).all();
  const byUser = new Map(rows.map(({ userId, diet, avoids }) => [userId, { diet, avoids }]));
  return new Map(userIds.map((userId) => [userId, byUser.get(userId) ?? noDietaryNeeds]));
}

export const getDietaryNeeds = (db: Reader, userId: string): DietaryNeeds => dietaryNeedsOf(db, [userId]).get(userId)!;

/** What in a recipe does not suit the viewer; nothing for visitors */
export function unsuitableForViewer({ db }: DbCtx, viewer: Viewer, catalog: Catalog): (recipe: Pick<RecipeInput, "language" | "ingredientCategories">) => FoodContent[] {
  const needs = viewer ? getDietaryNeeds(db, viewer.id) : noDietaryNeeds;
  if (needs.diet === null && needs.avoids.length === 0) return () => [];
  return (recipe) => unsuitableContents(contentsOfRecipe(catalog, recipe), needs);
}
