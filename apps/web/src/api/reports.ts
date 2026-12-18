import type { CreatedReport, CreateReportInput } from "@risu/shared/report";
import { request } from "./client";

export function createReport(input: CreateReportInput): Promise<CreatedReport> {
  return request("/reports", { method: "POST", body: input });
}
