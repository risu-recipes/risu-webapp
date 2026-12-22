import type { AdminFoodFilter } from "@risu/shared/foods/foodApi";
import { adminFoodFilters } from "@risu/shared/foods/foodApi";
import { foodLanguageOf } from "@risu/shared/foods/search";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { getUnmatchedFoodNameCount, listAdminFoods } from "../../../api/foods";
import { useAdminListPaging, useAdminListParams } from "../../../hooks/useAdminListParams";
import { useAsync } from "../../../hooks/useAsync";
import { useUrlSearchText } from "../../../hooks/useUrlSearchText";

export const FOODS_PAGE_SIZE = 50;

/**
 * The admin's food list: a search over both languages that loads once typing pauses, a filter (all, own, changed,
 * deleted) and paging, sorted by the names of the app language, all in the URL (see `useAdminListParams`).
 */
export function useAdminFoods() {
  const { i18n } = useTranslation();
  const language = foodLanguageOf(i18n.language);
  const params = useAdminListParams(adminFoodFilters);
  const { search: urlSearch, filter, page, show } = params;
  const query = urlSearch.trim();
  const load = useCallback(() => listAdminFoods({ q: query || undefined, filter, language, page, pageSize: FOODS_PAGE_SIZE }), [query, filter, language, page]);
  const { data, error, retry } = useAsync(load);
  const { counts, pages } = useAdminListPaging(data, params);
  // Counting the unmatched names goes through every recipe, so it loads once per visit of the list, not with each page
  const { data: unmatched } = useAsync(getUnmatchedFoodNameCount);
  const { searchText, setSearchText } = useUrlSearchText(urlSearch, (text) => show(text, filter, 1));

  return {
    language,
    search: searchText,
    setSearch: setSearchText,
    /** Whether the list shown is the result of a search */
    isSearch: query !== "",
    filter: filter ?? "all",
    setFilter: (next: AdminFoodFilter) => show(urlSearch, next, 1),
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
