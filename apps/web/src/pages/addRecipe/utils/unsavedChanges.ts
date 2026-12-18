import type { RecipeDraft } from "../../../models/recipe";
import type { PhotoChange } from "./photoEditor";
import type { StepPictureChanges } from "./stepPictures";
import { recipeToJson } from "./recipeJson";

/**
 * Whether the editor holds anything that would be lost on leaving: edited fields, a picked or removed
 * picture, or text in the JSON view (null while the form is shown) that was not put into the form yet.
 */
export function hasUnsavedChanges(
  initialJson: string,
  recipe: RecipeDraft,
  photoChange: PhotoChange | undefined,
  stepPictures: StepPictureChanges,
  editedJson: string | null = null
): boolean {
  return (
    JSON.stringify(recipe) !== initialJson ||
    photoChange !== undefined ||
    Object.keys(stepPictures).length > 0 ||
    (editedJson !== null && editedJson !== recipeToJson(recipe))
  );
}
