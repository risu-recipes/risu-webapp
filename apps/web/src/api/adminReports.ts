import type { Page } from "@risu/shared/admin";
import type { AdminReportDetail, AdminReportGroup, ReportStatusFilter } from "@risu/shared/report";
import { request } from "./client";

export type ReportAction = "dismiss" | "resolve" | "make-private" | "suspend-owner";

export function listReports(query: { status: ReportStatusFilter; page: number; pageSize: number }): Promise<Page<AdminReportGroup>> {
  return request("/admin/reports", { query });
}

export function getReport(id: string): Promise<AdminReportDetail> {
  return request(`/admin/reports/${encodeURIComponent(id)}`);
}

/** Acts on all open reports of the target of report `id`; `note` is kept with the resolution */
export function actOnReport(id: string, action: ReportAction, note?: string): Promise<AdminReportDetail> {
  return request(`/admin/reports/${encodeURIComponent(id)}/${action}`, { method: "POST", body: note ? { note } : {} });
}
