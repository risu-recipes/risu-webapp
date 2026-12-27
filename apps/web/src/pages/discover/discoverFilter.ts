import type { DiscoverQuery } from "@risu/shared/recipe";
import type { RecipeFactFilter } from "@/utils/recipeUtils/recipeFactFilter";
import { discoverSortOf } from "@risu/shared/recipe";
import { maxSearchLength } from "@risu/shared/schemaParts";
import { parseRecipeFactFilter, setRecipeFactParams } from "@/utils/recipeUtils/recipeFactFilter";

export const DISCOVER_SORTS = ["relevance", "rating", "newest", "totalTime"] as const;
export type DiscoverSort = (typeof DISCOVER_SORTS)[number];

export type DiscoverView = "recipes" | "collections";

/** What the Discover page shows; it lives in the URL so reload and back/forward keep it */
export interface DiscoverFilter extends RecipeFactFilter {
  view: DiscoverView;
  search: string;
  language: string | undefined;
  category: string | undefined;
  /** `here` for this server only, or the id of a community for its other servers; everywhere when not set */
  from: string | undefined;
  /** Only a choice that differs from the default: the best match while searching, the best rated otherwise */
  sort: DiscoverSort | undefined;
}

/** Without anything that narrows the list; the view and the sort are no filter */
export const NO_DISCOVER_FILTER = { search: "", language: undefined, category: undefined, from: undefined, time: "any", difficulty: "any" } as const satisfies Partial<DiscoverFilter>;

export const isDiscoverFiltered = (filter: DiscoverFilter): boolean =>
  Boolean(filter.search.trim() || filter.language || filter.category || filter.from) || filter.time !== "any" || filter.difficulty !== "any";

const isSort = (value: string | null): value is DiscoverSort => (DISCOVER_SORTS as readonly (string | null)[]).includes(value);

/** The chosen sort, or undefined when it is what the list does anyway (then the address does not hold it) */
function chosenSort(search: string, sort: DiscoverSort | undefined): DiscoverSort | undefined {
  // Relevance only means something with a search
  if (sort === "relevance" && !search.trim()) return undefined;
  return sort === discoverSortOf({ q: search }) ? undefined : sort;
}

export function parseDiscoverFilter(params: URLSearchParams): DiscoverFilter {
  const sort = params.get("sort");
  // A longer text (from a link; the field takes no more) is cut: the server would refuse it, and the list would only fail
  const search = (params.get("q") ?? "").slice(0, maxSearchLength);
  const language = params.get("language");
  return {
    view: params.get("view") === "collections" ? "collections" : "recipes",
    search,
    language: language && /^[a-z]{2,3}$/.test(language) ? language : undefined,
    category: params.get("category") || undefined,
    from: params.get("from") || undefined,
    ...parseRecipeFactFilter(params),
    sort: chosenSort(search, isSort(sort) ? sort : undefined),
  };
}

export function discoverFilterToParams(filter: DiscoverFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.view === "collections") params.set("view", "collections");
  if (filter.search) params.set("q", filter.search);
  if (filter.language) params.set("language", filter.language);
  if (filter.category) params.set("category", filter.category);
  if (filter.from) params.set("from", filter.from);
  setRecipeFactParams(params, filter);
  const sort = chosenSort(filter.search, filter.sort);
  if (sort) params.set("sort", sort);
  return params;
}

/** The sort the list has right now */
export function effectiveSort({ search, sort }: Pick<DiscoverFilter, "search" | "sort">): DiscoverSort {
  return discoverSortOf({ q: search, sort });
}

/** The query of `GET /discover` for a filter whose search text may still be settling */
export function toDiscoverQuery(filter: DiscoverFilter): Partial<DiscoverQuery> {
  const q = filter.search.trim();
  return {
    q: q || undefined,
    language: filter.language,
    category: filter.category,
    from: filter.from ?? "everywhere",
    totalTimeUnder: filter.time === "any" ? undefined : Number(filter.time) * 60,
    difficulty: filter.difficulty === "any" ? undefined : filter.difficulty,
    sort: effectiveSort({ search: q, sort: filter.sort }),
  };
}

/** The sort options to offer: relevance needs a search */
export function sortOptions(hasSearch: boolean): DiscoverSort[] {
  return DISCOVER_SORTS.filter((sort) => hasSearch || sort !== "relevance");
}
