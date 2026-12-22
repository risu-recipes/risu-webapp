import { userFilters } from "@risu/shared/admin";
import { useCallback } from "react";
import { listUsers } from "../../../api/admin";
import { useAdminListPaging, useAdminListParams } from "../../../hooks/useAdminListParams";
import { useAsync } from "../../../hooks/useAsync";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";

export const USERS_PAGE_SIZE = 25;

/**
 * The user list of the admin: a search that loads as you type, a filter (all, admins, suspended) and paging, all in
 * the URL (see `useAdminListParams`).
 */
export function useAdminUsers() {
  const params = useAdminListParams(userFilters);
  const { search, filter, page, show } = params;
  const query = useDebouncedValue(search.trim());
  const load = useCallback(() => listUsers({ q: query || undefined, filter, page, pageSize: USERS_PAGE_SIZE }), [query, filter, page]);
  const { data, error, isLoading, retry } = useAsync(load);
  const { counts, pages } = useAdminListPaging(data, params);

  return {
    search,
    setSearch: (text: string) => show(text, filter, 1),
    filter,
    setFilter: (next: typeof filter) => show(search, next, 1),
    counts,
    page,
    setPage: (next: number) => show(search, filter, next),
    pages,
    data,
    error,
    isLoading,
    retry,
  };
}
