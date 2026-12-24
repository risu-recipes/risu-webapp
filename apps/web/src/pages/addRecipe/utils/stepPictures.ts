import type { PhotoChange } from "@/utils/photos/photoEditor";
import { deleteStepPicture, putStepPicture } from "@/api/images";

/** Pending changes of the step pictures by step id, applied on save. */
export type StepPictureChanges = Record<string, PhotoChange>;

/** What a step shows: its pending change, else the stored picture (null for none). */
export function stepPictureSource(change: PhotoChange | undefined, storedUrl: string | null): string | null {
  if (change === "remove") return null;
  return change ? change.previewUrl : storedUrl;
}

/**
 * Uploads and deletes the step pictures as the changes say. A change of a step that is not in the
 * saved recipe anymore is dropped. Returns the errors of the ones that failed: the recipe is saved by then.
 */
export async function saveStepPictures(recipeId: string, changes: StepPictureChanges, stepIds: string[]): Promise<unknown[]> {
  const failures: unknown[] = [];
  for (const [stepId, change] of Object.entries(changes)) {
    if (!stepIds.includes(stepId)) continue;
    try {
      if (change === "remove") await deleteStepPicture(recipeId, stepId);
      else await putStepPicture(recipeId, stepId, change.set);
    } catch (error) {
      console.error(error);
      failures.push(error);
    }
  }
  return failures;
}
