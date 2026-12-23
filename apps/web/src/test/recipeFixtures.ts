import type { Category } from "@risu/shared/category";
import type { Recipe, RecipeOverview } from "../models/recipe";
import { getDefaultRecipe } from "../models/recipe";

/** A recipe as the API returns it, for tests; every field can be overridden */
export function makeRecipe(patch: Partial<Recipe> = {}): Recipe {
  return {
    ...getDefaultRecipe(),
    id: "r1",
    owner: { id: "u1", username: "jan", displayName: "Jan" },
    totalTime: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    hasCover: false,
    stepPictureIds: [],
    ingredientFoods: {},
    nutrition: null,
    imageVersion: 0,
    labelIds: [],
    lastCookedAt: null,
    saved: false,
    basedOn: null,
    community: { average: null, count: 0, mine: null },
    categories: [],
    title: "Soup",
    ...patch,
  };
}

/** An entry of a recipe list, for tests */
export function makeOverview(patch: Partial<RecipeOverview> = {}): RecipeOverview {
  const { ingredientCategories: _ingredients, stepCategories: _steps, note: _note, sources: _sources, ingredientFoods: _foods, nutrition: _nutrition, ...overview } = makeRecipe();
  return { ...overview, ...patch };
}

export function makeCategory(patch: Partial<Category> & Pick<Category, "id">): Category {
  return { name: patch.id, icon: "pot", tint: null, mealShare: null, ...patch };
}
