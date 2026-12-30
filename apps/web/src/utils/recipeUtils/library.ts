import type { Recipe, RecipeStub, RecipeSummary } from "@risu/shared/recipe";

export type LibraryEntry = RecipeSummary | RecipeStub;

export function isStub(entry: LibraryEntry): entry is RecipeStub {
  return "available" in entry && entry.available === false;
}

/** The owner's own rating on own recipes, the community average on others' */
export function shownRating(
  recipe: Pick<RecipeSummary, "owner" | "rating" | "community">,
  viewerId: string | undefined
): number | null {
  return recipe.owner.id === viewerId ? recipe.rating : recipe.community.average;
}

/** Same parts as the API builds it */
export function summaryOf(recipe: Recipe): RecipeSummary {
  const { ingredientCategories: _ingredients, stepCategories: _steps, note: _note, sources: _sources, ingredientFoods: _foods, nutrition: _nutrition, unsuitable: _unsuitable, myCopyId: _myCopyId, ...summary } = recipe;
  return summary;
}
