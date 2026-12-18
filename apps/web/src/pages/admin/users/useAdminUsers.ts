import { useCallback, useState } from "react";
import { listUsers } from "../../../api/admin";
import { useAsync } from "../../../hooks/useAsync";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { pageCount } from "../../../utils/admin/paging";

export const USERS_PAGE_SIZE = 25;

/** The user list of the admin: a search that loads as you type, paging, and a reload that keeps the list on screen. */
export function useAdminUsers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const query = useDebouncedValue(search.trim());
  const load = useCallback(() => listUsers({ q: query || undefined, page, pageSize: USERS_PAGE_SIZE }), [query, page]);
  const { data, error, isLoading, retry } = useAsync(load, version);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  // A delete can empty the last page; move to the page that is last now
  if (data?.page === page && page > pages) setPage(pages);

  const changeSearch = (text: string) => {
    setSearch(text);
    setPage(1);
  };

  return {
    search,
    setSearch: changeSearch,
    page,
    setPage,
    pages,
    data,
    error,
    isLoading,
    retry,
    reload: () => setVersion((count) => count + 1),
  };
}
