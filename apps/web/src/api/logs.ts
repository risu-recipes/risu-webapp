import type { LogDownloadFormat, LogEntry, LogFilter } from "@risu/shared/log";
import type { Page } from "@risu/shared/page";
import { request } from "./client";
import { downloadFile } from "./download";

export function listLogs(query: LogFilter & { page: number; pageSize: number }): Promise<Page<LogEntry>> {
  return request("/admin/logs", { query });
}

/** Saves the entries matching `filter` as a file, under the name the server gives it; resolves once the browser has the link */
export function downloadLogs(filter: LogFilter, format: LogDownloadFormat): Promise<void> {
  const params = new URLSearchParams({ format });
  for (const [key, value] of Object.entries(filter)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return downloadFile(`/admin/logs/download?${params.toString()}`, format === "ndjson" ? "logs.ndjson" : "logs.log", "/admin/logs/download/check");
}
