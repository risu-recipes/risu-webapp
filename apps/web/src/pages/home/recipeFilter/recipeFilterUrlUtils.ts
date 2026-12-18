import type { RecipeVisibility } from "@risu/shared/recipe";
import type { SortConfig } from "../../../utils/recipeUtils/sortUtils";
import { recipeVisibilities } from "@risu/shared/recipe";
import {
  RecipeSortTypes,

} from "../../../utils/recipeUtils/sortUtils";

const SEARCH_PARAM_QUERY = "q";
const SEARCH_PARAM_CATEGORIES = "categories";
const SEARCH_PARAM_LABELS = "labels";
const SEARCH_PARAM_SOURCE = "source";
const SEARCH_PARAM_VISIBILITY = "visibility";
const SEARCH_PARAM_TIME = "time";
const SEARCH_PARAM_DIFFICULTY = "difficulty";
const SEARCH_PARAM_SORT = "sort";
const SEARCH_PARAM_ORDER = "order";

export const DEFAULT_SORT: SortConfig = {
  type: RecipeSortTypes.createdOn,
  direction: false,
};

export const TIME_FILTERS = ["any", "30", "60"] as const;
export const DIFFICULTY_FILTERS = ["any", "easy", "medium", "hard"] as const;
export const SOURCE_FILTERS = ["any", "mine", "saved"] as const;
export const VISIBILITY_FILTERS = ["any", ...recipeVisibilities] as const;

/** "any" or the maximum total time in minutes. */
export type TimeFilter = (typeof TIME_FILTERS)[number];
export type DifficultyFilter = (typeof DIFFICULTY_FILTERS)[number];
/** Whose recipes: any, only the viewer's own, or only the ones they saved. */
export type SourceFilter = (typeof SOURCE_FILTERS)[number];
export type VisibilityFilter = "any" | RecipeVisibility;

export interface RecipeFilterData {
  search: string;
  categories: string[];
  /** Recipes with at least one of these labels. */
  labels: string[];
  source: SourceFilter;
  visibility: VisibilityFilter;
  time: TimeFilter;
  difficulty: DifficultyFilter;
}

export const DEFAULT_FILTER: RecipeFilterData = {
  search: "",
  categories: [],
  labels: [],
  source: "any",
  visibility: "any",
  time: "any",
  difficulty: "any",
};

/** Which filters the sheet offers; one it does not show must not narrow the list either */
export interface FilterOffer {
  /** False once the labels have loaded and there are none to pick (always for visitors) */
  labels: boolean;
  /** Visitors only see public recipes, so they get no visibility filter */
  visibility: boolean;
  /** Visitors have no recipes of their own and none saved, so they get no Mine and Saved chips */
  source: boolean;
}

export const ALL_FILTERS_OFFERED: FilterOffer = { labels: true, visibility: true, source: true };

/** The ids of a comma separated param; only known ones once the known ids are loaded. */
function parseIds(value: string | null, validIds: Set<string>): string[] {
  const ids = value?.split(",").filter(Boolean) ?? [];
  return validIds.size > 0 ? ids.filter((id) => validIds.has(id)) : ids;
}

export function parseFilterFromSearchParams(
  searchParams: URLSearchParams,
  validCategoryIds: Set<string>,
  validLabelIds: Set<string> = new Set(),
  offer: FilterOffer = ALL_FILTERS_OFFERED
): RecipeFilterData {
  const q = searchParams.get(SEARCH_PARAM_QUERY) ?? "";
  const categories = parseIds(searchParams.get(SEARCH_PARAM_CATEGORIES), validCategoryIds);
  const labels = offer.labels ? parseIds(searchParams.get(SEARCH_PARAM_LABELS), validLabelIds) : [];
  const source = offer.source ? SOURCE_FILTERS.find((s) => s === searchParams.get(SEARCH_PARAM_SOURCE)) : undefined;
  const visibility = offer.visibility
    ? VISIBILITY_FILTERS.find((v) => v === searchParams.get(SEARCH_PARAM_VISIBILITY))
    : undefined;
  const time = TIME_FILTERS.find((t) => t === searchParams.get(SEARCH_PARAM_TIME));
  const difficulty = DIFFICULTY_FILTERS.find(
    (d) => d === searchParams.get(SEARCH_PARAM_DIFFICULTY)
  );
  return {
    search: q,
    categories,
    labels,
    source: source ?? "any",
    visibility: visibility ?? "any",
    time: time ?? "any",
    difficulty: difficulty ?? "any",
  };
}

export function parseSortFromSearchParams(
  searchParams: URLSearchParams
): SortConfig {
  const sortParam = searchParams.get(SEARCH_PARAM_SORT);
  const type =
    sortParam &&
    Object.values(RecipeSortTypes).includes(sortParam as RecipeSortTypes)
      ? (sortParam as RecipeSortTypes)
      : RecipeSortTypes.createdOn;
  const order = searchParams.get(SEARCH_PARAM_ORDER);
  const direction = order === "asc";
  return { type, direction };
}

export function filterAndSortToSearchParams(
  filter: RecipeFilterData,
  sort: SortConfig
): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.search) params.set(SEARCH_PARAM_QUERY, filter.search);
  if (filter.categories.length > 0)
    params.set(SEARCH_PARAM_CATEGORIES, filter.categories.join(","));
  if (filter.labels.length > 0)
    params.set(SEARCH_PARAM_LABELS, filter.labels.join(","));
  if (filter.source !== "any") params.set(SEARCH_PARAM_SOURCE, filter.source);
  if (filter.visibility !== "any")
    params.set(SEARCH_PARAM_VISIBILITY, filter.visibility);
  if (filter.time !== "any") params.set(SEARCH_PARAM_TIME, filter.time);
  if (filter.difficulty !== "any")
    params.set(SEARCH_PARAM_DIFFICULTY, filter.difficulty);
  if (sort.type !== DEFAULT_SORT.type)
    params.set(SEARCH_PARAM_SORT, sort.type);
  if (sort.direction !== DEFAULT_SORT.direction)
    params.set(SEARCH_PARAM_ORDER, sort.direction ? "asc" : "desc");
  return params;
}

/** Whether anything but the search text narrows the list; the sort does not. */
export function hasActiveFilters(filter: RecipeFilterData): boolean {
  return (
    filter.categories.length > 0 ||
    filter.labels.length > 0 ||
    filter.source !== "any" ||
    filter.visibility !== "any" ||
    filter.time !== "any" ||
    filter.difficulty !== "any"
  );
}
