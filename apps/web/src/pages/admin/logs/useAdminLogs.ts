import type { LogDownloadFormat } from "@risu/shared/log";
import type { LogFilterState } from "../../../utils/admin/logFilters";
import { useCallback, useEffect, useState } from "react";
import { downloadLogs, listLogs } from "../../../api/logs";
import { useAsync } from "../../../hooks/useAsync";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { DEFAULT_LOG_FILTERS, logFilterQuery } from "../../../utils/admin/logFilters";
import { pageCount } from "../../../utils/admin/paging";

export const LOGS_PAGE_SIZE = 50;
export const LOGS_REFRESH_MS = 10_000;

/**
 * The log entries of the admin: filters (the search loads as you type), paging, and an auto-refresh that reloads
 * the page every few seconds while keeping the list on screen.
 */
export function useAdminLogs() {
  const [filters, setFilters] = useState<LogFilterState>(DEFAULT_LOG_FILTERS);
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [version, setVersion] = useState(0);
  const search = useDebouncedValue(filters.search.trim());
  const { minLevel, area, range } = filters;

  const load = useCallback(() => listLogs({ ...logFilterQuery({ search, minLevel, area, range }, new Date()), page, pageSize: LOGS_PAGE_SIZE }), [search, minLevel, area, range, page]);
  const { data, error, retry } = useAsync(load, version);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => setVersion((count) => count + 1), LOGS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  // Entries pruned on the server can shorten the list under the current page
  if (data?.page === page && page > pages) setPage(pages);

  return {
    filters,
    /** Changes some filters and goes back to the first page */
    update: (patch: Partial<LogFilterState>) => {
      setFilters((current) => ({ ...current, ...patch }));
      setPage(1);
    },
    page,
    setPage,
    pages,
    data,
    error,
    retry,
    autoRefresh,
    setAutoRefresh,
    /** Saves what the filters select, as of now */
    download: (format: LogDownloadFormat) => downloadLogs(logFilterQuery({ ...filters, search }, new Date()), format),
  };
}
