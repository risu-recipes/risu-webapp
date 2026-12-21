import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";
import { listUsers } from "../../../api/admin";
import { useAsync } from "../../../hooks/useAsync";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { pageCount } from "../../../utils/admin/paging";

export const USERS_PAGE_SIZE = 25;

/**
 * The user list of the admin: a search that loads as you type, and paging.
 * Search and page live in the URL (`?q=mia&page=2`, replaced while typing), so going to a user and back keeps them.
 */
export function useAdminUsers() {
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const query = useDebouncedValue(search.trim());
  const load = useCallback(() => listUsers({ q: query || undefined, page, pageSize: USERS_PAGE_SIZE }), [query, page]);
  const { data, error, isLoading, retry } = useAsync(load);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;

  const show = useCallback(
    (nextSearch: string, nextPage: number) => {
      const next = new URLSearchParams();
      if (nextSearch) next.set("q", nextSearch);
      if (nextPage > 1) next.set("page", String(nextPage));
      setParams(next, { replace: true });
    },
    [setParams]
  );

  // A delete can empty the last page; move to the page that is last now
  const shownPage = data?.page;
  useEffect(() => {
    if (shownPage === page && page > pages) show(search, pages);
  }, [shownPage, page, pages, search, show]);

  return {
    search,
    setSearch: (text: string) => show(text, 1),
    page,
    setPage: (next: number) => show(search, next),
    pages,
    data,
    error,
    isLoading,
    retry,
  };
}
