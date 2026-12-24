import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveRecipe, unsaveRecipe } from "@/api/saved";
import { useToastAction } from "@/hooks/useToastAction";

/**
 * Whether the viewer has saved a recipe, with a toggle. The tick shows at once and goes back with an error toast when
 * the request fails; `onChanged` runs after the server took the change, with the new state, so the page can reload the recipe or remember it.
 */
export function useRecipeSaved(recipeId: string, saved: boolean, onChanged: (saved: boolean) => void) {
  const { t } = useTranslation("community");
  const { isPending, run } = useToastAction();
  const [chosen, setChosen] = useState<boolean | null>(null);
  // The reloaded recipe agrees with the choice: from now on it is the truth again
  if (chosen === saved) setChosen(null);
  const isSaved = chosen ?? saved;

  const toggle = async () => {
    const next = !isSaved;
    setChosen(next);
    const done = await run(
      async () => {
        await (next ? saveRecipe(recipeId) : unsaveRecipe(recipeId));
        onChanged(next);
      },
      { failure: t("addToCollection.failed") }
    );
    if (!done) setChosen(null);
  };

  return { isSaved, isPending, toggle };
}
