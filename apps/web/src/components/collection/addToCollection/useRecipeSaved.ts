import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveRecipe, unsaveRecipe } from "@/api/saved";
import { useToastAction } from "@/hooks/useToastAction";

/** Optimistic; reverted with a toast on failure */
export function useRecipeSaved(recipeId: string, saved: boolean, onChanged: (saved: boolean) => void) {
  const { t } = useTranslation("community");
  const { isPending, run } = useToastAction();
  const [chosen, setChosen] = useState<boolean | null>(null);
  // The reload agrees, so trust the server value again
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
