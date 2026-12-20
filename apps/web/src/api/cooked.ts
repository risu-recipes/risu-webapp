import type { CookedEvent, CookingHistory, CookingScope } from "@risu/shared/recipe";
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

/** What the viewer (`me`) or their household cooked from `from` (included) to `to` (not included), both ISO times */
export function getCookingHistory(from: string, to: string, scope: CookingScope): Promise<CookingHistory> {
  return request("/cooked", { query: { from, to, scope } });
}
