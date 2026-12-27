import type { Recipe, SavedRecipe } from "@risu/shared/recipe";
import { request } from "./client";

const recipePath = (id: string) => `/recipes/${encodeURIComponent(id)}`;

export async function listSaved(): Promise<SavedRecipe[]> {
  return (await request<{ items: SavedRecipe[] }>("/saved")).items;
}

export function saveRecipe(id: string): Promise<Recipe> {
  return request(`${recipePath(id)}/save`, { method: "PUT" });
}

export function unsaveRecipe(id: string): Promise<void> {
  return request(`${recipePath(id)}/save`, { method: "DELETE" });
}

/** Allowed once a week per recipe, then 429 */
export function requestPublic(id: string): Promise<{ requestedAt: string }> {
  return request(`/saved/${encodeURIComponent(id)}/request-public`, { method: "POST" });
}

export function copyRecipe(id: string): Promise<Recipe> {
  return request(`${recipePath(id)}/copy`, { method: "POST" });
}
