import type { RecipeCategory } from "../../models/recipe";

/** What an imported recipe says about its categories */
interface NamedCategories {
  categoryIds: string[];
  categories: { id: string; name: string }[];
}

/** A file name for a recipe's export, e.g. "Tomato soup" becomes "Tomato-soup". */
export function recipeFileName(title: string): string {
  const name = title.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return name || "recipe";
}

/** The known categories an imported recipe refers to, by id or name. */
export function matchCategories(
  recipe: NamedCategories,
  categories: RecipeCategory[]
): RecipeCategory[] {
  return categories.filter(
    (c) =>
      recipe.categoryIds.includes(c.id) ||
      recipe.categories.some((rc) => rc.id === c.id || rc.name === c.name)
  );
}

/**
 * The category ids an imported recipe ends up with: the known categories it
 * names by id or name. Without a category list nothing can be matched, so
 * the ids stay as the recipe says.
 */
export function resolveCategoryIds(
  recipe: NamedCategories,
  categories: RecipeCategory[]
): string[] {
  return categories.length
    ? matchCategories(recipe, categories).map((c) => c.id)
    : recipe.categoryIds;
}
