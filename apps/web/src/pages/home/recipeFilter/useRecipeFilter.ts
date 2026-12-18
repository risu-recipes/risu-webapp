import type { Label } from "@risu/shared/label";
import type { RecipeCategory, RecipeOverview } from "../../../models/recipe";
import type {
  SortConfig,
} from "../../../utils/recipeUtils/sortUtils";
import type { FilterOffer, RecipeFilterData } from "./recipeFilterUrlUtils";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  sortRecipesByType,
} from "../../../utils/recipeUtils/sortUtils";
import { applyRecipeFilter } from "./applyRecipeFilter";
import {
  ALL_FILTERS_OFFERED,
  DEFAULT_FILTER,
  DEFAULT_SORT,
  filterAndSortToSearchParams,
  parseFilterFromSearchParams,
  parseSortFromSearchParams,

} from "./recipeFilterUrlUtils";

const SEARCH_DEBOUNCE_MS = 250;

export interface RecipeFilterState {
  filter: RecipeFilterData;
  sort: SortConfig;
  /** What the search field shows; written to the URL shortly after typing stops. */
  searchText: string;
  setSearchText: (searchText: string) => void;
  setFilter: (filter: RecipeFilterData) => void;
  setSort: (sort: SortConfig) => void;
  /** Clears the filter options and the sort; keeps the search, the category and the source chip. */
  reset: () => void;
  /** The recipes matching the filter, in sort order. */
  result: RecipeOverview[];
}

/** Filter and sort of the recipe list. The URL is the source of truth, so reload and back/forward work. */
export function useRecipeFilter(
  recipes: RecipeOverview[],
  categories: RecipeCategory[],
  labels: Label[] = [],
  viewerId?: string,
  { labels: offersLabels, visibility: offersVisibility, source: offersSource }: FilterOffer = ALL_FILTERS_OFFERED
): RecipeFilterState {
  const [searchParams, setSearchParams] = useSearchParams();
  const validCategoryIds = useMemo(
    () => new Set(categories.map((c) => c.id)),
    [categories]
  );
  const validLabelIds = useMemo(
    () => new Set(labels.map((l) => l.id)),
    [labels]
  );
  const offer = useMemo(
    () => ({ labels: offersLabels, visibility: offersVisibility, source: offersSource }),
    [offersLabels, offersVisibility, offersSource]
  );
  const filter = useMemo(
    () => parseFilterFromSearchParams(searchParams, validCategoryIds, validLabelIds, offer),
    [searchParams, validCategoryIds, validLabelIds, offer]
  );
  const sort = useMemo(
    () => parseSortFromSearchParams(searchParams),
    [searchParams]
  );

  // The field is typed into directly; following the URL (e.g. back/forward) replaces the text.
  const [searchText, setSearchText] = useState(filter.search);
  const [urlSearch, setUrlSearch] = useState(filter.search);
  if (urlSearch !== filter.search) {
    setUrlSearch(filter.search);
    setSearchText(filter.search);
  }

  useEffect(() => {
    if (searchText === filter.search) return;
    const timeout = setTimeout(
      () =>
        setSearchParams(
          (prev) =>
            filterAndSortToSearchParams(
              {
                ...parseFilterFromSearchParams(prev, validCategoryIds, validLabelIds, offer),
                search: searchText,
              },
              parseSortFromSearchParams(prev)
            ),
          { replace: true }
        ),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timeout);
  }, [searchText, filter.search, validCategoryIds, validLabelIds, offer, setSearchParams]);

  const result = useMemo(
    () =>
      applyRecipeFilter(recipes, filter, viewerId).sort((a, b) =>
        sortRecipesByType(a, b, sort, viewerId)
      ),
    [recipes, filter, sort, viewerId]
  );

  const write = (nextFilter: RecipeFilterData, nextSort: SortConfig) =>
    setSearchParams(
      filterAndSortToSearchParams({ ...nextFilter, search: searchText }, nextSort),
      { replace: true }
    );

  return {
    filter,
    sort,
    searchText,
    setSearchText,
    setFilter: (next) => write(next, sort),
    setSort: (next) => write(filter, next),
    reset: () =>
      write(
        { ...DEFAULT_FILTER, categories: filter.categories, source: filter.source },
        DEFAULT_SORT
      ),
    result,
  };
}
