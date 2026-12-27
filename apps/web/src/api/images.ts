import type { PicturePosition } from "@risu/shared/image";
import type { Recipe } from "@risu/shared/recipe";
import { request } from "./client";

export function putCover(recipeId: string, image: Blob): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cover`, { method: "PUT", body: image });
}

export function putCoverPosition(recipeId: string, position: PicturePosition): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cover/position`, { method: "PUT", body: position });
}

export function deleteCover(recipeId: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/cover`, { method: "DELETE" });
}

/** The step must be in the saved recipe */
export function putStepPicture(recipeId: string, stepId: string, image: Blob): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/steps/${encodeURIComponent(stepId)}/picture`, { method: "PUT", body: image });
}

export function deleteStepPicture(recipeId: string, stepId: string): Promise<Recipe> {
  return request(`/recipes/${encodeURIComponent(recipeId)}/steps/${encodeURIComponent(stepId)}/picture`, { method: "DELETE" });
}
