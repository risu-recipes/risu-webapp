import type { Category } from "@risu/shared/category";

/** Categories by name, ignoring case and accents, in the app language's order */
export function sortCategories<T extends Pick<Category, "name">>(categories: T[]): T[] {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
