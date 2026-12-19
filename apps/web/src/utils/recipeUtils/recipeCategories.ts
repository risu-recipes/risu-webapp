import type { Category } from "@risu/shared/category";

/**
 * Adds to a recipe the categories its `categoryIds` name; ids without a known category are left out.
 * Takes the categories first, so a list of recipes looks them up in one map.
 */
export function withCategories(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return <T extends { categoryIds: string[] }>(recipe: T): T & { categories: Category[] } => ({
    ...recipe,
    categories: recipe.categoryIds.flatMap((id) => byId.get(id) ?? []),
  });
}
