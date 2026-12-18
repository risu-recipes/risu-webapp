import type { Page } from "@risu/shared/admin";
import type { Recipe, RecipeInput, RecipeListQuery, RecipeSummary } from "@risu/shared/recipe";
import { maxRecipePageSize } from "@risu/shared/recipe";
import { request } from "./client";

type ListQuery = Partial<Omit<RecipeListQuery, "page" | "pageSize">>;

export function listRecipes(query: ListQuery & { page?: number; pageSize?: number } = {}, signal?: AbortSignal): Promise<Page<RecipeSummary>> {
  return request("/recipes", { query, signal });
}

/** Every recipe of the scopes (all pages), each recipe once: a household recipe of your own is in `mine` and `household` */
export async function listAllRecipes(scopes: NonNullable<RecipeListQuery["scope"]>[]): Promise<RecipeSummary[]> {
  const byId = new Map<string, RecipeSummary>();
  for (const scope of scopes) {
    for (let page = 1; ; page++) {
      const result = await listRecipes({ scope, page, pageSize: maxRecipePageSize });
      for (const recipe of result.items) {
        byId.set(recipe.id, recipe);
      }
      if (page * result.pageSize >= result.total) {
        break;
      }
    }
  }
  return [...byId.values()];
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
