import type { StepPictureChanges } from "./stepPictures";
import type { RecipeDraft } from "@/models/recipe";
import type { CoverChange } from "@/utils/photos/photoEditor";
import { hasCoverChange } from "@/utils/photos/photoEditor";
import { comparableRecipe } from "./editorRecipe";
import { recipeToJson } from "./recipeJson";

/**
 * Whether the editor holds anything that would be lost on leaving: edited fields, a picked, removed or
 * adjusted picture, or text in the JSON view (null while the form is shown) that was not put into the form yet.
 * `initial` is the `comparableRecipe` of the recipe as it started.
 */
export function hasUnsavedChanges(
  initial: string,
  recipe: RecipeDraft,
  cover: CoverChange,
  stepPictures: StepPictureChanges,
  editedJson: string | null = null
): boolean {
  return (
    comparableRecipe(recipe) !== initial ||
    hasCoverChange(cover) ||
    Object.keys(stepPictures).length > 0 ||
    // An empty field, waiting for something to be pasted, is nothing to lose
    (!!editedJson?.trim() && editedJson !== recipeToJson(recipe))
  );
}
