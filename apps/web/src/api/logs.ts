import type { Page } from "@risu/shared/admin";
import type { LogDownloadFormat, LogEntry, LogFilter } from "@risu/shared/log";
import { request } from "./client";
import { downloadFile } from "./download";

export function listLogs(query: LogFilter & { page: number; pageSize: number }): Promise<Page<LogEntry>> {
  return request("/admin/logs", { query });
}

/** Saves the entries matching `filter` as a file, under the name the server gives it */
export function downloadLogs(filter: LogFilter, format: LogDownloadFormat): Promise<void> {
  const params = new URLSearchParams({ format });
  for (const [key, value] of Object.entries(filter)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return downloadFile(`/admin/logs/download?${params.toString()}`, format === "ndjson" ? "logs.ndjson" : "logs.log");
}
