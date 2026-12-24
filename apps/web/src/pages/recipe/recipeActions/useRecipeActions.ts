import type { RecipeVisibility } from "@risu/shared/recipe";
import type { Recipe } from "@/models/recipe";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { setRecipeLabels, updateRecipe } from "@/api/recipes";
import { saveRecipe, unsaveRecipe } from "@/api/saved";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { saveBlob } from "@/utils/download/saveBlob";
import { recipeFileName } from "@/utils/recipeUtils/exportImportUtils";
import { toRecipeInput } from "@/utils/recipeUtils/recipeInput";
import { undoToast } from "@/utils/undoToast";

/** What the actions sheet does to a recipe; `onChanged` runs after the server took a change. */
export function useRecipeActions(recipe: Recipe, onChanged: () => void) {
  const { t } = useTranslation("recipe");
  const { isPending, run } = useToastAction((error, fallback) => (isApiRequestError(error) && error.code === "recipe_changed" ? t("actions.changedElsewhere") : apiErrorMessage(error, fallback)));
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

  const saveAgain = () =>
    run(
      async () => {
        await saveRecipe(recipe.id);
        // Removing it took the viewer's labels off as well
        if (labelIds.length > 0) await setRecipeLabels(recipe.id, labelIds);
        onChanged();
      },
      { failure: t("actions.saveFailed") }
    );

  const removeFromSaved = async () => {
    const isRemoved = await run(
      async () => {
        await unsaveRecipe(recipe.id);
        onChanged();
      },
      { failure: t("unavailable.removeFailed") }
    );
    if (!isRemoved) return;
    // Only public recipes can be saved again
    if (recipe.visibility === "public") undoToast(t("unavailable.removed"), () => void saveAgain());
    else toast(t("unavailable.removed"));
  };

  const exportJson = () => saveBlob(new Blob([JSON.stringify(recipe, null, 2)], { type: "application/json" }), `${recipeFileName(recipe.title)}.json`);

  return { isPending, labelIds, changeVisibility, changeLabels, removeFromSaved, exportJson };
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
