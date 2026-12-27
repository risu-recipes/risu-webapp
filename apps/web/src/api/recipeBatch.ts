import type { Recipe } from "@risu/shared/recipe";
import type { BatchCollectionsResult, batchCollectionsSchema, BatchDeleteResult, BatchLinksResult, batchLinksSchema, BatchReadResult, BatchVisibility, BatchVisibilityResult, CollectionContents } from "@risu/shared/recipeBatch";
import type { z } from "zod";
import { request } from "./client";

export type BatchLinksInput = z.input<typeof batchLinksSchema>;
export type BatchCollectionsInput = z.input<typeof batchCollectionsSchema>;

// All or nothing: nothing changes if a recipe is gone (404 recipes_gone) or not the viewer's to change
const post = <T>(action: string, body: unknown) => request<T>(`/recipes/batch/${action}`, { method: "POST", body });

export const changeRecipeLabels = (changes: BatchLinksInput) => post<BatchLinksResult>("labels", changes);
export const changeRecipeCategories = (changes: BatchLinksInput) => post<BatchLinksResult>("categories", changes);
export const changeRecipeCollections = (changes: BatchCollectionsInput) => post<BatchCollectionsResult>("collections", changes);

export async function listCollectionContents(): Promise<CollectionContents[]> {
  const { items } = await request<{ items: CollectionContents[] }>("/collections/contents");
  return items;
}

export const changeRecipeVisibility = (changes: BatchVisibility["changes"]) => post<BatchVisibilityResult>("visibility", { changes });

/** Other people's recipes are only removed from saved */
export const deleteRecipes = (recipeIds: string[]) => post<BatchDeleteResult>("delete", { recipeIds });

/** In the order asked for */
export async function readRecipes(recipeIds: string[]): Promise<Recipe[]> {
  const { items } = await post<BatchReadResult>("read", { recipeIds });
  return items;
}
