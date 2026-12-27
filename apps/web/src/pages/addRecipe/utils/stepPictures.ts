import type { PhotoChange } from "@/utils/photos/photoEditor";
import { deleteStepPicture, putStepPicture } from "@/api/images";

/** Applied on save */
export type StepPictureChanges = Record<string, PhotoChange>;

export function stepPictureSource(change: PhotoChange | undefined, storedUrl: string | null): string | null {
  if (change === "remove") return null;
  return change ? change.previewUrl : storedUrl;
}

/** Changes for steps not in the saved recipe are dropped. Returns errors: the recipe is saved by then. */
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
