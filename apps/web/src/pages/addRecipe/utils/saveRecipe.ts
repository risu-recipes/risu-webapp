import type { RecipeDraft } from "../../../models/recipe";
import type { PhotoChange } from "./photoEditor";
import type { StepPictureChanges } from "./stepPictures";
import { createRecipe, updateRecipe } from "../../../api/recipes";
import { isRateLimited } from "../../../utils/retryWait/retryWait";
import { saveCover } from "./photoEditor";
import { saveStepPictures } from "./stepPictures";

export interface SavedRecipe {
  id: string;
  /** Set when the recipe is saved but a cover or step picture change failed; a rate limit wins, since it says what to do */
  photoError?: unknown;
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
  const failures: unknown[] = [];
  try {
    await saveCover(saved.id, photoChange);
  } catch (error) {
    console.error(error);
    failures.push(error);
  }
  const stepIds = payload.stepCategories.flatMap((group) => group.steps.map((step) => step.id));
  failures.push(...(await saveStepPictures(saved.id, stepPictures, stepIds)));
  if (failures.length === 0) return { id: saved.id };
  return { id: saved.id, photoError: failures.find(isRateLimited) ?? failures[0] };
}
