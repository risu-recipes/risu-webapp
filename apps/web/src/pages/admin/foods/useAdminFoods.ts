import type { AdminFoodFilter } from "@risu/shared/foods/foodApi";
import { foodLanguageOf } from "@risu/shared/foods/search";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { getUnmatchedFoodNameCount, listAdminFoods } from "@/api/foods";
import { useAsync } from "@/hooks/useAsync";
import { useUrlSearchText } from "@/hooks/useUrlSearchText";
import { useAdminListPaging, useAdminListParams } from "../pagedList/useAdminListParams";

export const FOODS_PAGE_SIZE = 50;

/** Foods that are not checked yet have a page of their own */
export const foodListFilters = ["all", "own", "changed", "deleted"] as const satisfies AdminFoodFilter[];

export function useAdminFoods() {
  const { i18n } = useTranslation();
  const language = foodLanguageOf(i18n.language);
  const params = useAdminListParams(foodListFilters);
  const { search: urlSearch, filter, page, show } = params;
  const query = urlSearch.trim();
  const load = useCallback(() => listAdminFoods({ q: query || undefined, filter, language, page, pageSize: FOODS_PAGE_SIZE }), [query, filter, language, page]);
  const { data, error, retry } = useAsync(load);
  const { counts, pages } = useAdminListPaging(data, params);
  // Counting unmatched names goes through every recipe, so load once per visit, not per page
  const { data: unmatched } = useAsync(getUnmatchedFoodNameCount);
  const { searchText, setSearchText } = useUrlSearchText(urlSearch, (text) => show(text, filter, 1));

  return {
    language,
    search: searchText,
    setSearch: setSearchText,
    isSearch: query !== "",
    filter: filter ?? "all",
    setFilter: (next: (typeof foodListFilters)[number]) => show(urlSearch, next, 1),
    counts,
    unmatched: unmatched?.count,
    page,
    setPage: (next: number) => show(urlSearch, filter, next),
    pages,
    data,
    error,
    retry,
  };
}
