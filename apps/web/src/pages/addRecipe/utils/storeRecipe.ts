import type { StepPictureChanges } from "./stepPictures";
import type { RecipeDraft } from "@/models/recipe";
import type { CoverChange } from "@/utils/photos/photoEditor";
import { isApiRequestError } from "@/api/client";
import { deleteCover, putCover, putCoverPosition } from "@/api/images";
import { createRecipe, updateRecipe } from "@/api/recipes";
import { saveCover } from "@/utils/photos/photoEditor";
import { isRateLimited } from "@/utils/retryWait";
import { saveStepPictures } from "./stepPictures";

/** `baseUpdatedAt` avoids overwriting a newer version; `createId` marks every try of a new one */
export type SaveTarget = { recipeId: string; baseUpdatedAt?: string } | { createId: string };

export interface SavedRecipe {
  id: string;
  /** Nothing saved: changed elsewhere since the draft started */
  hasConflict?: boolean;
  /** Recipe saved but a picture change failed; a rate limit wins, as it says what to do */
  photoError?: unknown;
}

/** False when there is a newer version */
async function saveOver(recipeId: string, payload: RecipeDraft, baseUpdatedAt?: string): Promise<boolean> {
  try {
    await updateRecipe(recipeId, payload, baseUpdatedAt);
    return true;
  } catch (error) {
    if (isApiRequestError(error) && error.code === "recipe_changed") return false;
    throw error;
  }
}

async function saveContent(target: SaveTarget, payload: RecipeDraft): Promise<{ id: string; isSaved: boolean }> {
  if ("recipeId" in target) return { id: target.recipeId, isSaved: await saveOver(target.recipeId, payload, target.baseUpdatedAt) };
  const { recipe, isNew } = await createRecipe(payload, target.createId);
  // An earlier try saved and only its answer was lost: save over that creation, but ask before overwriting a later
  // version
  return { id: recipe.id, isSaved: isNew || (await saveOver(recipe.id, payload, recipe.createdAt)) };
}

/** Pictures have their own routes, and a step must be saved before it can have one */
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
