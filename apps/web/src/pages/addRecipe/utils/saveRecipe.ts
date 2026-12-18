import type { RecipeDraft } from "../../../models/recipe";
import type { PhotoChange } from "./photoEditor";
import type { StepPictureChanges } from "./stepPictures";
import { createRecipe, updateRecipe } from "../../../api/recipes";
import { saveCover } from "./photoEditor";
import { saveStepPictures } from "./stepPictures";

export interface SavedRecipe {
  id: string;
  /** The recipe is saved but a cover or step picture change failed */
  photoFailed: boolean;
}

/**
 * Saves the recipe (a new one without `recipeId`), then applies the cover and step picture changes:
 * pictures have routes of their own, and a step must be saved before it can have one.
 * `baseUpdatedAt` is the version the edit started from, so a newer one is not overwritten.
 */
export async function saveRecipe(
  recipeId: string | undefined,
  payload: RecipeDraft,
  photoChange?: PhotoChange,
  stepPictures: StepPictureChanges = {},
  baseUpdatedAt?: string
): Promise<SavedRecipe> {
  const saved = recipeId ? await updateRecipe(recipeId, payload, baseUpdatedAt) : await createRecipe(payload);
  let photoFailed = false;
  try {
    await saveCover(saved.id, photoChange);
  } catch (error) {
    console.error(error);
    photoFailed = true;
  }
  const stepIds = payload.stepCategories.flatMap((group) => group.steps.map((step) => step.id));
  if ((await saveStepPictures(saved.id, stepPictures, stepIds)) > 0) photoFailed = true;
  return { id: saved.id, photoFailed };
}
