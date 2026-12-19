import type { RecipeFilterData } from "./recipeFilterUrlUtils";
import { i18n } from "../../../i18n/i18n";
import { hasActiveFilters } from "./recipeFilterUrlUtils";

/** Id of the category toggle that stands for "no category filter". */
export const ALL_CATEGORIES = "all";

/** The category ids to filter by for a selected toggle. */
export function categorySelection(id: string): string[] {
  return id === ALL_CATEGORIES ? [] : [id];
}

const SOURCE_PREFIX = "source:";

/** The chip that is selected: a source (own, saved), a category, or "all". */
export function chipSelection(filter: RecipeFilterData): string {
  return filter.source !== "any" ? SOURCE_PREFIX + filter.source : (filter.categories[0] ?? ALL_CATEGORIES);
}

/** The filter after a chip was chosen: a source and a category exclude each other. */
export function selectChip(filter: RecipeFilterData, id: string): RecipeFilterData {
  const source = id.startsWith(SOURCE_PREFIX) ? id.slice(SOURCE_PREFIX.length) : "any";
  return {
    ...filter,
    source: source === "mine" || source === "saved" ? source : "any",
    categories: source === "any" ? categorySelection(id) : [],
  };
}

/** Whether a setting of the filter sheet narrows the list. The category and source chips under the search have their own row, so they do not count. */
export function hasSheetFilters(filter: RecipeFilterData): boolean {
  return hasActiveFilters({ ...filter, categories: [], source: "any" });
}

/** Saved recipes that are gone follow the real ones, but only while nothing narrows the list (a stub has no category, label or time). */
export function showsStubs(filter: RecipeFilterData): boolean {
  return filter.source !== "mine" && !filter.search && !hasActiveFilters({ ...filter, source: "any" });
}

/** e.g. "1 recipe", "24 recipes". */
export function formatRecipeCount(count: number): string {
  return i18n.t("home:recipeCount", { count });
}

/** Why the list shows no recipes: there are none at all, the search finds none, or the filters exclude them all. */
export type EmptyKind = "none" | "search" | "filters";

export function emptyKind(
  totalCount: number,
  shownCount: number,
  filter: RecipeFilterData
): EmptyKind | undefined {
  if (shownCount > 0) return undefined;
  if (totalCount === 0) return "none";
  return filter.search && !hasActiveFilters(filter) ? "search" : "filters";
}
