import type { CookedElsewhereInput, CookedEvent, CookingHistory, CookingScope } from "@risu/shared/recipe";
import { request } from "./client";

export async function listCooked(recipeId: string): Promise<CookedEvent[]> {
  const { items } = await request<{ items: CookedEvent[] }>(`/recipes/${encodeURIComponent(recipeId)}/cooked`);
  return items;
}

/** Without `cookedAt` it means now */
export function logCooked(recipeId: string, cookedAt?: string): Promise<CookedEvent> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cooked`, { method: "POST", body: cookedAt ? { cookedAt } : {} });
}

export function deleteCooked(recipeId: string, eventId: string): Promise<void> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cooked/${encodeURIComponent(eventId)}`, { method: "DELETE" });
}

/** For a recipe of another server or a source that is not copied */
export function logCookedElsewhere(input: CookedElsewhereInput): Promise<Pick<CookedEvent, "id" | "cookedAt">> {
  return request("/cooked", { method: "POST", body: input });
}

export function deleteCookedElsewhere(id: string): Promise<void> {
  return request(`/cooked/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** from inclusive, to exclusive, ISO times */
export function getCookingHistory(from: string, to: string, scope: CookingScope): Promise<CookingHistory> {
  return request("/cooked", { query: { from, to, scope } });
}
