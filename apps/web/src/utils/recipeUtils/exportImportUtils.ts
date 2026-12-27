import type { RecipeCategory } from "@/models/recipe";

interface NamedCategories {
  categoryIds: string[];
  categories: { id: string; name: string }[];
}

export function recipeFileName(title: string): string {
  const name = title.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return name || "recipe";
}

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

/** Without a category list nothing can be matched, so ids stay as the recipe says */
export function resolveCategoryIds(
  recipe: NamedCategories,
  categories: RecipeCategory[]
): string[] {
  return categories.length
    ? matchCategories(recipe, categories).map((c) => c.id)
    : recipe.categoryIds;
}
