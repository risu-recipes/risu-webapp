import type { AdminUserPage, UserFilter } from "@risu/shared/admin";
import { userFilters } from "@risu/shared/admin";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { listUsers } from "../../../api/admin";
import { useAsync } from "../../../hooks/useAsync";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { pageCount } from "../../../utils/admin/paging";

export const USERS_PAGE_SIZE = 25;

/**
 * The user list of the admin: a search that loads as you type, a filter (all, admins, suspended) and paging.
 * Search, filter and page live in the URL (`?q=mia&filter=suspended&page=2`, replaced on change), so going to a user
 * and back keeps them.
 */
export function useAdminUsers() {
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const rawFilter = params.get("filter");
  const filter = userFilters.find((name) => name === rawFilter);
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const query = useDebouncedValue(search.trim());
  const load = useCallback(() => listUsers({ q: query || undefined, filter, page, pageSize: USERS_PAGE_SIZE }), [query, filter, page]);
  const { data, error, isLoading, retry } = useAsync(load);

  // The tab labels keep the last counts while the next list loads, so they do not blink
  const [counts, setCounts] = useState<AdminUserPage["counts"]>();
  if (data && data.counts !== counts) setCounts(data.counts);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;

  const show = useCallback(
    (nextSearch: string, nextFilter: UserFilter | undefined, nextPage: number) => {
      const next = new URLSearchParams();
      if (nextSearch) next.set("q", nextSearch);
      if (nextFilter) next.set("filter", nextFilter);
      if (nextPage > 1) next.set("page", String(nextPage));
      setParams(next, { replace: true });
    },
    [setParams]
  );

  // A delete can empty the last page; move to the page that is last now
  const shownPage = data?.page;
  useEffect(() => {
    if (shownPage === page && page > pages) show(search, filter, pages);
  }, [shownPage, page, pages, search, filter, show]);

  return {
    search,
    setSearch: (text: string) => show(text, filter, 1),
    filter,
    setFilter: (next: UserFilter | undefined) => show(search, next, 1),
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
