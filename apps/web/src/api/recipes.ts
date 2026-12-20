import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeInput, RecipeListQuery, RecipeSummary } from "@risu/shared/recipe";
import { request } from "./client";

type ListQuery = Partial<Omit<RecipeListQuery, "page" | "pageSize">>;

export function listRecipes(query: ListQuery & { page?: number; pageSize?: number } = {}, signal?: AbortSignal): Promise<Page<RecipeSummary>> {
  return request("/recipes", { query, signal });
}

export function getRecipe(id: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}`);
}

export function createRecipe(input: RecipeInput): Promise<Recipe> {
  return request("/recipes", { method: "POST", body: input });
}

/** `baseUpdatedAt`: the `updatedAt` the change started from; the server answers 409 `recipe_changed` if it is out of date */
export function updateRecipe(id: string, input: RecipeInput, baseUpdatedAt?: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}`, { method: "PUT", body: baseUpdatedAt ? { ...input, baseUpdatedAt } : input });
}

export function deleteRecipe(id: string): Promise<void> {
  return request(`/recipes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function setRecipeLabels(id: string, labelIds: string[]): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}/labels`, { method: "PUT", body: { labelIds } });
}
