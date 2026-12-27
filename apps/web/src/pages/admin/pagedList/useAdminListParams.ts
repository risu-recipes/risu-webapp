import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { pageCount } from "./paging";

interface AdminListParams<F extends string> {
  search: string;
  /** Unset for all entries */
  filter: F | undefined;
  page: number;
  /** Replaces the history entry */
  show: (search: string, filter: F | undefined, page: number) => void;
}

/** Kept in the URL (`?q=mia&filter=suspended&page=2`, replaced on change); "all" equals none and is left out */
export function useAdminListParams<F extends string>(filters: readonly F[]): AdminListParams<F> {
  const [params, setParams] = useSearchParams();
  const rawFilter = params.get("filter");
  const show = useCallback(
    (nextSearch: string, nextFilter: F | undefined, nextPage: number) => {
      const next = new URLSearchParams();
      if (nextSearch) next.set("q", nextSearch);
      if (nextFilter && nextFilter !== "all") next.set("filter", nextFilter);
      if (nextPage > 1) next.set("page", String(nextPage));
      setParams(next, { replace: true });
    },
    [setParams]
  );
  return {
    search: params.get("q") ?? "",
    filter: filters.find((name) => name === rawFilter && name !== "all"),
    page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    show,
  };
}

interface ListPage<C> {
  page: number;
  pageSize: number;
  total: number;
  counts?: C;
}

/**
 * Filter counts keep their last values while loading so labels don't blink; a page past the end moves to the
 * last
 */
export function useAdminListPaging<C, F extends string>(data: ListPage<C> | undefined, { search, filter, page, show }: AdminListParams<F>) {
  const [counts, setCounts] = useState<C>();
  if (data && data.counts !== counts) setCounts(data.counts);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  const shownPage = data?.page;
  useEffect(() => {
    if (shownPage === page && page > pages) show(search, filter, pages);
  }, [shownPage, page, pages, search, filter, show]);

  return { counts, pages };
}
