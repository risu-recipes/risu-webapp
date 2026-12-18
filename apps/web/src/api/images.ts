import type { Recipe } from "@risu/shared/recipe";
import { request } from "./client";

/** Replaces the cover; the answer is the recipe with its new image version */
export function putCover(recipeId: string, image: Blob): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cover`, { method: "PUT", body: image });
}

export function deleteCover(recipeId: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cover`, { method: "DELETE" });
}

/** Replaces the picture of one step; the step must be in the saved recipe */
export function putStepPicture(recipeId: string, stepId: string, image: Blob): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/steps/${encodeURIComponent(stepId)}/picture`, { method: "PUT", body: image });
}

export function deleteStepPicture(recipeId: string, stepId: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/steps/${encodeURIComponent(stepId)}/picture`, { method: "DELETE" });
}
