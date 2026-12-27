import type { RecipeFilterData } from "./recipeFilterUrlUtils";
import { i18n } from "@/i18n/i18n";
import { hasActiveFilters } from "./recipeFilterUrlUtils";

export const ALL_CATEGORIES = "all";

export function categorySelection(id: string): string[] {
  return id === ALL_CATEGORIES ? [] : [id];
}

const SOURCE_PREFIX = "source:";

export function chipSelection(filter: RecipeFilterData): string {
  return filter.source !== "any" ? SOURCE_PREFIX + filter.source : (filter.categories[0] ?? ALL_CATEGORIES);
}

/** A source and a category exclude each other */
export function selectChip(filter: RecipeFilterData, id: string): RecipeFilterData {
  const source = id.startsWith(SOURCE_PREFIX) ? id.slice(SOURCE_PREFIX.length) : "any";
  return {
    ...filter,
    source: source === "mine" || source === "saved" ? source : "any",
    categories: source === "any" ? categorySelection(id) : [],
  };
}

/** Category and source chips have their own row, so they do not count */
export function hasSheetFilters(filter: RecipeFilterData): boolean {
  return hasActiveFilters({ ...filter, categories: [], source: "any" });
}

/** Stubs have no category, label or time, so they show only while nothing narrows the list */
export function showsStubs(filter: RecipeFilterData): boolean {
  return filter.source !== "mine" && !filter.search && !hasActiveFilters({ ...filter, source: "any" });
}

export function formatRecipeCount(count: number): string {
  return i18n.t("home:recipeCount", { count });
}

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
