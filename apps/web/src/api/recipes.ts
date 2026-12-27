import type { ImportedRecipeResult, Recipe, RecipeInput } from "@risu/shared/recipe";
import { request, requestWithStatus } from "./client";

/** Nothing is saved */
export function importRecipeFromUrl(url: string): Promise<ImportedRecipeResult> {
  return request("/recipes/import-url", { method: "POST", body: { url } });
}

export function getRecipe(id: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}`);
}

/**
 * `createId` is the same for every try of saving this recipe. When an earlier try got through, the server
 * returns that recipe with `isNew` false and changes nothing
 */
export async function createRecipe(input: RecipeInput, createId: string): Promise<{ recipe: Recipe; isNew: boolean }> {
  const { status, data } = await requestWithStatus<Recipe>("/recipes", { method: "POST", body: { ...input, createId } });
  return { recipe: data, isNew: status === 201 };
}

/** baseUpdatedAt is the updatedAt the change started from; the server answers 409 recipe_changed if stale */
export function updateRecipe(id: string, input: RecipeInput, baseUpdatedAt?: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}`, { method: "PUT", body: baseUpdatedAt ? { ...input, baseUpdatedAt } : input });
}

export function deleteRecipe(id: string): Promise<void> {
  return request(`/recipes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function setRecipeLabels(id: string, labelIds: string[]): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}/labels`, { method: "PUT", body: { labelIds } });
}
