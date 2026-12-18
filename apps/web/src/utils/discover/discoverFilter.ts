import type { DiscoverQuery } from "@risu/shared/recipe";

export const DISCOVER_SORTS = ["relevance", "newest", "rating"] as const;
export type DiscoverSort = (typeof DISCOVER_SORTS)[number];

export type DiscoverView = "recipes" | "collections";

/** What the Discover page shows; it lives in the URL so reload and back/forward keep it */
export interface DiscoverFilter {
  view: DiscoverView;
  search: string;
  language: string | undefined;
  category: string | undefined;
  /** Only the choices the person made; relevance is the default while searching, newest otherwise */
  sort: Exclude<DiscoverSort, "relevance"> | undefined;
}

export const DEFAULT_DISCOVER_FILTER: DiscoverFilter = { view: "recipes", search: "", language: undefined, category: undefined, sort: undefined };

export function parseDiscoverFilter(params: URLSearchParams): DiscoverFilter {
  const sort = params.get("sort");
  const language = params.get("language");
  return {
    view: params.get("view") === "collections" ? "collections" : "recipes",
    search: params.get("q") ?? "",
    language: language && /^[a-z]{2,3}$/.test(language) ? language : undefined,
    category: params.get("category") || undefined,
    sort: sort === "newest" || sort === "rating" ? sort : undefined,
  };
}

export function discoverFilterToParams(filter: DiscoverFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.view === "collections") params.set("view", "collections");
  if (filter.search) params.set("q", filter.search);
  if (filter.language) params.set("language", filter.language);
  if (filter.category) params.set("category", filter.category);
  if (filter.sort) params.set("sort", filter.sort);
  return params;
}

/** The sort the API gets: relevance only means something with a search */
export function effectiveSort(filter: Pick<DiscoverFilter, "search" | "sort">): DiscoverSort {
  return filter.sort ?? (filter.search.trim() ? "relevance" : "newest");
}

/** The query of `GET /discover` for a filter whose search text may still be settling */
export function toDiscoverQuery(filter: DiscoverFilter): Partial<DiscoverQuery> {
  const q = filter.search.trim();
  return {
    q: q || undefined,
    language: filter.language,
    category: filter.category,
    sort: effectiveSort({ search: q, sort: filter.sort }),
  };
}

/** The sort options to offer: relevance needs a search */
export function sortOptions(hasSearch: boolean): DiscoverSort[] {
  return hasSearch ? ["relevance", "newest", "rating"] : ["newest", "rating"];
}
