import type { BatchShoppingResult, ShoppingAdded } from "@risu/shared/recipeBatch";
import type { manualItemSchema, ShoppingList, ShoppingRemoval, ShoppingRemoved } from "@risu/shared/shopping";
import type { z } from "zod";
import { request } from "./client";

const base = "/shopping-list";

export function getShoppingList(): Promise<ShoppingList> {
  return request(base);
}

/** All ingredients when ingredientIds is left out */
export function addRecipeToList(recipeId: string, amountMultiplier: number, ingredientIds?: string[]): Promise<ShoppingList> {
  return request(`${base}/recipes`, { method: "POST", body: ingredientIds ? { recipeId, amountMultiplier, ingredientIds } : { recipeId, amountMultiplier } });
}

/** Recipes already on the list stay as they are; the answer holds what was added */
export function addRecipesToList(recipeIds: string[]): Promise<BatchShoppingResult> {
  return request(`${base}/recipes/batch`, { method: "POST", body: { recipeIds } });
}

export function takeBackRecipes(added: ShoppingAdded): Promise<ShoppingList> {
  return request(`${base}/recipes/batch/undo`, { method: "POST", body: added });
}

export function setGroupServings(groupId: string, amountMultiplier: number): Promise<ShoppingList> {
  return request(`${base}/recipes/${encodeURIComponent(groupId)}`, { method: "PATCH", body: { amountMultiplier } });
}

export function removeGroup(groupId: string): Promise<ShoppingRemoval> {
  return request(`${base}/recipes/${encodeURIComponent(groupId)}`, { method: "DELETE" });
}

export function checkItems(ids: string[], checked: boolean): Promise<ShoppingList> {
  return request(`${base}/items/check`, { method: "POST", body: { ids, checked } });
}

export function clearChecked(): Promise<ShoppingRemoval> {
  return request(`${base}/clear-checked`, { method: "POST" });
}

export function restoreRemoved(removed: ShoppingRemoved): Promise<ShoppingList> {
  return request(`${base}/restore`, { method: "POST", body: { removed } });
}

/** `amount` is null when the item has none */
export type ManualItemInput = z.output<typeof manualItemSchema>;

export function addManualItem(input: ManualItemInput): Promise<ShoppingList> {
  return request(`${base}/items`, { method: "POST", body: input });
}

export function editManualItem(id: string, input: ManualItemInput): Promise<ShoppingList> {
  return request(`${base}/items/${encodeURIComponent(id)}`, { method: "PATCH", body: input });
}

export function clearList(): Promise<ShoppingRemoval> {
  return request(`${base}/clear`, { method: "POST" });
}

export function removeItem(id: string): Promise<ShoppingRemoval> {
  return request(`${base}/items/${encodeURIComponent(id)}`, { method: "DELETE" });
}
