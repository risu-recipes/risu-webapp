import type { Category } from "@risu/shared/category";

/** Unknown ids are left out; categories come first so a list shares one map */
export function withCategories(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return <T extends { categoryIds: string[] }>(recipe: T): T & { categories: Category[] } => ({
    ...recipe,
    categories: recipe.categoryIds.flatMap((id) => byId.get(id) ?? []),
  });
}
