import type { AdminSource, CreateSourceInput, RecipeSource, SourcePreview, UpdateSourceInput } from "@risu/shared/source";
import { request } from "./client";

export async function listSources(): Promise<RecipeSource[]> {
  return (await request<{ items: RecipeSource[] }>("/sources")).items;
}

const admin = "/admin/sources";
const sourcePath = (key: string) => `${admin}/${encodeURIComponent(key)}`;

export async function listAdminSources(): Promise<AdminSource[]> {
  return (await request<{ items: AdminSource[] }>(admin)).items;
}

export function getAdminSource(key: string): Promise<AdminSource> {
  return request(sourcePath(key));
}

export function previewSource(address: string, apiKey: string): Promise<SourcePreview> {
  return request(`${admin}/preview`, { method: "POST", body: { address, apiKey } });
}

export function createSource(source: CreateSourceInput): Promise<AdminSource> {
  return request(admin, { method: "POST", body: source });
}

export function updateSource(key: string, changes: UpdateSourceInput): Promise<AdminSource> {
  return request(sourcePath(key), { method: "PATCH", body: changes });
}

export function deleteSource(key: string): Promise<void> {
  return request(sourcePath(key), { method: "DELETE" });
}
