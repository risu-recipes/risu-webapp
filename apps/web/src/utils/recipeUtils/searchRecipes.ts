import type { RecipeOverview } from "@/models/recipe";
import { textSearch } from "@risu/shared/text";
import { compareNames } from "../compareNames";

export const maxPickerResults = 50;

export interface PickerOption {
  recipe: RecipeOverview;
  /** A private recipe in a household plan: the others could not see it, so it cannot be picked */
  isPrivate: boolean;
}

/** Household plan: private recipes last, marked. Capped, as it is for picking by typing */
export function searchRecipes(recipes: RecipeOverview[], text: string, isShared = false): PickerOption[] {
  const hasSearched = textSearch(text);
  return recipes
    .filter((recipe) => hasSearched(recipe.title))
    .map((recipe) => ({ recipe, isPrivate: isShared && recipe.visibility === "private" }))
    .toSorted((a, b) => Number(a.isPrivate) - Number(b.isPrivate) || compareNames(a.recipe.title, b.recipe.title))
    .slice(0, maxPickerResults);
}
