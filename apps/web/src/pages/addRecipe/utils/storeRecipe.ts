import type { StepPictureChanges } from "./stepPictures";
import type { RecipeDraft } from "@/models/recipe";
import type { CoverChange } from "@/utils/photos/photoEditor";
import { isApiRequestError } from "@/api/client";
import { deleteCover, putCover, putCoverPosition } from "@/api/images";
import { createRecipe, updateRecipe } from "@/api/recipes";
import { saveCover } from "@/utils/photos/photoEditor";
import { isRateLimited } from "@/utils/retryWait";
import { saveStepPictures } from "./stepPictures";

/** Over which version of a saved recipe (`baseUpdatedAt`, so a newer one is not overwritten), or as a new one, whose `createId` marks every try */
export type SaveTarget = { recipeId: string; baseUpdatedAt?: string } | { createId: string };

export interface SavedRecipe {
  id: string;
  /** Nothing was saved: the recipe changed elsewhere since the draft was started */
  hasConflict?: boolean;
  /** Set when the recipe is saved but a cover or step picture change failed; a rate limit wins, since it says what to do */
  photoError?: unknown;
}

/** Saves over the version of the recipe the draft started from; false when there is a newer one */
async function saveOver(recipeId: string, payload: RecipeDraft, baseUpdatedAt?: string): Promise<boolean> {
  try {
    await updateRecipe(recipeId, payload, baseUpdatedAt);
    return true;
  } catch (error) {
    if (isApiRequestError(error) && error.code === "recipe_changed") return false;
    throw error;
  }
}

/** Without the pictures */
async function saveContent(target: SaveTarget, payload: RecipeDraft): Promise<{ id: string; isSaved: boolean }> {
  if ("recipeId" in target) return { id: target.recipeId, isSaved: await saveOver(target.recipeId, payload, target.baseUpdatedAt) };
  const { recipe, isNew } = await createRecipe(payload, target.createId);
  // An earlier try got through and only its answer was lost: what was typed since goes over what that try stored, which is
  // the recipe as it was created. A newer version was made elsewhere, and is not overwritten without asking
  return { id: recipe.id, isSaved: isNew || (await saveOver(recipe.id, payload, recipe.createdAt)) };
}

/**
 * Saves the recipe, then applies the cover and step picture changes: pictures have routes of their own, and a step must
 * be saved before it can have one.
 */
export async function storeRecipe(target: SaveTarget, payload: RecipeDraft, cover: CoverChange = {}, stepPictures: StepPictureChanges = {}): Promise<SavedRecipe> {
  const { id, isSaved } = await saveContent(target, payload);
  if (!isSaved) return { id, hasConflict: true };
  const failures: unknown[] = [];
  try {
    await saveCover({ put: (image) => putCover(id, image), remove: () => deleteCover(id), setPosition: (position) => putCoverPosition(id, position) }, cover);
  } catch (error) {
    console.error(error);
    failures.push(error);
  }
  const stepIds = payload.stepCategories.flatMap((group) => group.steps.map((step) => step.id));
  failures.push(...(await saveStepPictures(id, stepPictures, stepIds)));
  if (failures.length === 0) return { id };
  return { id, photoError: failures.find(isRateLimited) ?? failures[0] };
}
