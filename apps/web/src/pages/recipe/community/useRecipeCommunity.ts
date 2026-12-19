import type { Recipe } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { rateRecipe, unrateRecipe } from "../../../api/ratings";
import { copyRecipe, saveRecipe, unsaveRecipe } from "../../../api/saved";
import { useToastAction } from "../../../hooks/useToastAction";

/** What a viewer does with someone else's public recipe: save it, copy it (owners copy their own too), rate it. `onChanged` runs after the server took a change. */
export function useRecipeCommunity(recipe: Recipe, onChanged: () => void) {
  const { t } = useTranslation("recipe");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();

  const toggleSaved = () =>
    run(
      async () => {
        await (recipe.saved ? unsaveRecipe(recipe.id) : saveRecipe(recipe.id));
        onChanged();
      },
      { success: recipe.saved ? t("community.unsaved") : t("community.saved"), failure: t("community.saveFailed") }
    );

  const copy = () =>
    run(
      async () => {
        const created = await copyRecipe(recipe.id);
        navigate(`/recipe/${created.id}`);
      },
      { success: t("community.copied"), failure: t("community.copyFailed") }
    );

  /** Tapping the stars the viewer gave already takes the rating away again */
  const rate = (stars: number) =>
    run(
      async () => {
        await (stars === recipe.community.mine ? unrateRecipe(recipe.id) : rateRecipe(recipe.id, stars));
        onChanged();
      },
      { failure: t("community.rateFailed") }
    );

  return { isPending, toggleSaved, copy, rate };
}
