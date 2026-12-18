import type { Category } from "@risu/shared/category";

/** The recipe with the categories its `categoryIds` name; ids without a known category are left out */
export function withCategories<T extends { categoryIds: string[] }>(recipe: T, categories: Category[]): T & { categories: Category[] } {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return {
    ...recipe,
    categories: recipe.categoryIds.flatMap((id) => byId.get(id) ?? []),
  };
}
