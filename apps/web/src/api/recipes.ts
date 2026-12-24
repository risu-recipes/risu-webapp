import type { ImportedRecipeResult, Recipe, RecipeInput } from "@risu/shared/recipe";
import { request, requestWithStatus } from "./client";

/** Reads a recipe from a web page: the recipe in the editor's JSON import format, and the page's picture; nothing is saved */
export function importRecipeFromUrl(url: string): Promise<ImportedRecipeResult> {
  return request("/recipes/import-url", { method: "POST", body: { url } });
}

export function getRecipe(id: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(id)}`);
}

/**
 * `createId` marks every try of saving this recipe: when an earlier one got through and only its answer was lost, the server
 * answers with the recipe it made then (`isNew` is false) and changes nothing
 */
export async function createRecipe(input: RecipeInput, createId: string): Promise<{ recipe: Recipe; isNew: boolean }> {
  const { status, data } = await requestWithStatus<Recipe>("/recipes", { method: "POST", body: { ...input, createId } });
  return { recipe: data, isNew: status === 201 };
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
