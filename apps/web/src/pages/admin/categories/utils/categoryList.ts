import type { Category } from "@risu/shared/category";
import { compareNames } from "@/utils/compareNames";

/** Categories by name, in the app language's order */
export function sortCategories<T extends Pick<Category, "name">>(categories: T[]): T[] {
  return [...categories].sort((a, b) => compareNames(a.name, b.name));
}
