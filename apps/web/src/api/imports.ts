import type { ImportInfo, ImportJob, ImportPreview, ImportRunInput } from "@risu/shared/import";
import { request } from "./client";

export function getImportInfo(): Promise<ImportInfo> {
  return request<ImportInfo>("/me/imports");
}

/** Sent raw as application/octet-stream so the server can stream to disk and detect the format */
export function uploadImport(file: File, signal?: AbortSignal): Promise<ImportPreview> {
  return request<ImportPreview>("/me/imports", { method: "POST", body: file.slice(0, file.size, "application/octet-stream"), query: { name: file.name }, signal });
}

export function getImport(id: string, signal?: AbortSignal): Promise<ImportJob> {
  return request<ImportJob>(`/me/imports/${encodeURIComponent(id)}`, { signal });
}

export function runImport(id: string, choices: ImportRunInput): Promise<ImportJob> {
  return request<ImportJob>(`/me/imports/${encodeURIComponent(id)}/run`, { method: "POST", body: choices });
}
