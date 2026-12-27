import type { Category } from "@risu/shared/category";
import { compareNames } from "@/utils/compareNames";

export type CategoryWithShare = Category & { mealShare: number };

/** Largest share first, ties by name */
export function shareRows(categories: Category[]): CategoryWithShare[] {
  return categories
    .filter((category): category is CategoryWithShare => category.mealShare !== null)
    .sort((a, b) => b.mealShare - a.mealShare || compareNames(a.name, b.name));
}
