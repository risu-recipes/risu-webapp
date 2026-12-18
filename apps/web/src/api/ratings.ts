import type { Recipe } from "@risu/shared/recipe";
import { request } from "./client";

export function rateRecipe(id: string, stars: number): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}/rating`, { method: "PUT", body: { stars } });
}

export function unrateRecipe(id: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}/rating`, { method: "DELETE" });
}
