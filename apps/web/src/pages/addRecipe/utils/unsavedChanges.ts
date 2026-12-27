import type { StepPictureChanges } from "./stepPictures";
import type { RecipeDraft } from "@/models/recipe";
import type { CoverChange } from "@/utils/photos/photoEditor";
import { hasCoverChange } from "@/utils/photos/photoEditor";
import { comparableRecipe } from "./editorRecipe";
import { recipeToJson } from "./recipeJson";

/** `editedJson` is null while the form shows. `initial` is the starting `comparableRecipe`. */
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
    // An empty paste field is nothing to lose
    (!!editedJson?.trim() && editedJson !== recipeToJson(recipe))
  );
}
