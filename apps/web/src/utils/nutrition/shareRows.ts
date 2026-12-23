import type { Category } from "@risu/shared/category";

/** A category that has a share of the day */
export type CategoryWithShare = Category & { mealShare: number };

/** The categories that have a share of the day, the largest first, equal ones by name */
export function shareRows(categories: Category[]): CategoryWithShare[] {
  return categories
    .filter((category): category is CategoryWithShare => category.mealShare !== null)
    .sort((a, b) => b.mealShare - a.mealShare || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
