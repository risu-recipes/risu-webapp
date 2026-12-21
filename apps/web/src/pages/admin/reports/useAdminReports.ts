import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import { listReports } from "../../../api/adminReports";
import { useAsync } from "../../../hooks/useAsync";
import { pageCount } from "../../../utils/admin/paging";

export const REPORTS_PAGE_SIZE = 25;
export type ReportTab = "open" | "closed";

/** The report groups of one tab, with paging and a reload that keeps the list on screen. */
export function useAdminReports() {
  // The tab lives in the URL (`?status=resolved`), so going to a report and back keeps it
  const [params, setParams] = useSearchParams();
  const tab: ReportTab = params.get("status") === "resolved" ? "closed" : "open";
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => listReports({ status: tab, page, pageSize: REPORTS_PAGE_SIZE }), [tab, page]);
  const { data, error, retry } = useAsync(load, version);
  const pages = data ? pageCount(data.total, data.pageSize) : 1;

  // Closing the last group of the last page would otherwise leave an empty page with no way back
  if (data && page > pages) setPage(pages);

  return {
    tab,
    setTab: (next: ReportTab) => {
      setParams(next === "closed" ? { status: "resolved" } : {}, { replace: true });
      setPage(1);
    },
    page,
    setPage,
    pages,
    data,
    error,
    retry,
    reload: () => setVersion((count) => count + 1),
  };
}
