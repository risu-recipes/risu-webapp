import type { ImportInfo, ImportJob, ImportPreview, ImportRunInput } from "@risu/shared/import";
import { request } from "./client";

/** The largest file the server takes and the formats it reads */
export function getImportInfo(): Promise<ImportInfo> {
  return request<ImportInfo>("/me/imports");
}

/**
 * Sends the file as it is (no form encoding, so the server can stream it to disk) and gets what is in it. The type
 * is always `application/octet-stream`: the server finds out the format itself.
 */
export function uploadImport(file: File, signal?: AbortSignal): Promise<ImportPreview> {
  return request<ImportPreview>("/me/imports", { method: "POST", body: file.slice(0, file.size, "application/octet-stream"), query: { name: file.name }, signal });
}

export function getImport(id: string, signal?: AbortSignal): Promise<ImportJob> {
  return request<ImportJob>(`/me/imports/${encodeURIComponent(id)}`, { signal });
}

export function runImport(id: string, choices: ImportRunInput): Promise<ImportJob> {
  return request<ImportJob>(`/me/imports/${encodeURIComponent(id)}/run`, { method: "POST", body: choices });
}
