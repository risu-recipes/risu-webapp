import type { LogDownloadFormat } from "@risu/shared/log";
import type { LogFilterState } from "./utils/logFilters";
import { useCallback, useEffect, useState } from "react";
import { downloadLogs, listLogs } from "@/api/logs";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { pageCount } from "../pagedList/paging";
import { DEFAULT_LOG_FILTERS, logFilterQuery } from "./utils/logFilters";

export const LOGS_PAGE_SIZE = 50;
export const LOGS_REFRESH_MS = 10_000;

export function useAdminLogs() {
  const [filters, setFilters] = useState<LogFilterState>(DEFAULT_LOG_FILTERS);
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const search = useDebouncedValue(filters.search.trim());
  const { minLevel, area, range } = filters;

  const load = useCallback(() => listLogs({ ...logFilterQuery({ search, minLevel, area, range }, new Date()), page, pageSize: LOGS_PAGE_SIZE }), [search, minLevel, area, range, page]);
  const { data, error, retry, reload } = useAsync(load);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(reload, LOGS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, reload]);

  const pages = data ? pageCount(data.total, data.pageSize) : 1;
  // Entries pruned on the server can shorten the list under the current page
  if (data?.page === page && page > pages) setPage(pages);

  return {
    filters,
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
    download: (format: LogDownloadFormat) => downloadLogs(logFilterQuery({ ...filters, search }, new Date()), format),
  };
}
