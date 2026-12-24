import { useCallback } from "react";
import { listReports } from "@/api/adminReports";
import { useAsync } from "@/hooks/useAsync";
import { useAdminListPaging, useAdminListParams } from "../pagedList/useAdminListParams";

export const REPORTS_PAGE_SIZE = 25;
export type ReportTab = "open" | "closed";

/** The report groups of one tab; tab and page live in the URL (`?filter=closed&page=2`), so going to a report and back keeps them. */
export function useAdminReports() {
  // Open is what an address without a filter shows
  const params = useAdminListParams(["closed"]);
  const { filter, page, show } = params;
  const tab: ReportTab = filter ?? "open";
  const load = useCallback(() => listReports({ status: tab, page, pageSize: REPORTS_PAGE_SIZE }), [tab, page]);
  const { data, error, retry } = useAsync(load);
  const { pages } = useAdminListPaging(data, params);

  return {
    tab,
    setTab: (next: ReportTab) => show("", next === "closed" ? next : undefined, 1),
    page,
    setPage: (next: number) => show("", filter, next),
    pages,
    data,
    error,
    retry,
  };
}
