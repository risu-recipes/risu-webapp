import type { RecipeVisibility } from "@risu/shared/recipe";
import type { Recipe } from "../../../models/recipe";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../../../api/client";
import { setRecipeLabels, updateRecipe } from "../../../api/recipes";
import { useToastAction } from "../../../hooks/useToastAction";
import { accountErrorMessage } from "../../../utils/auth/accountErrorMessage";
import { saveBlob } from "../../../utils/download/saveBlob";
import { recipeFileName } from "../../../utils/recipeUtils/exportImportUtils";
import { toRecipeInput } from "../../../utils/recipeUtils/recipeInput";

/** What the actions sheet does to a recipe; `onChanged` runs after the server took a change. */
export function useRecipeActions(recipe: Recipe, onChanged: () => void) {
  const { t } = useTranslation("recipe");
  const { isPending, run } = useToastAction((error, fallback) => (isApiRequestError(error) && error.code === "recipe_changed" ? t("actions.changedElsewhere") : accountErrorMessage(error, fallback)));
  // The recipe reloads only after a change was saved, so a quick second tap must build on the first one, not on the old labels
  const [unsavedLabelIds, setUnsavedLabelIds] = useState<string[] | null>(null);
  if (unsavedLabelIds && !isPending && sameIds(unsavedLabelIds, recipe.labelIds)) {
    setUnsavedLabelIds(null);
  }
  const labelIds = unsavedLabelIds ?? recipe.labelIds;

  const changeVisibility = (visibility: RecipeVisibility) =>
    run(
      async () => {
        await updateRecipe(recipe.id, { ...toRecipeInput(recipe), visibility }, recipe.updatedAt);
        onChanged();
      },
      { success: t("actions.visibilityChanged"), failure: t("actions.saveFailed") }
    );

  const changeLabels = async (ids: string[]) => {
    if (isPending) return;
    setUnsavedLabelIds(ids);
    const saved = await run(
      async () => {
        await setRecipeLabels(recipe.id, ids);
        onChanged();
      },
      { failure: t("actions.saveFailed") }
    );
    if (!saved) setUnsavedLabelIds(null);
  };

  const exportJson = () => saveBlob(new Blob([JSON.stringify(recipe, null, 2)], { type: "application/json" }), `${recipeFileName(recipe.title)}.json`);

  return { isPending, labelIds, changeVisibility, changeLabels, exportJson };
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
