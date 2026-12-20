import type { FC } from "react";
import { Checkbox } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRecipeSaved } from "../../../hooks/useRecipeSaved";

export interface SaveState {
  /** Whether the viewer has saved the recipe, as the page loaded it */
  saved: boolean;
  /** Runs after the server took a change, with the new state, so the page can reload the recipe or remember it */
  onChanged: (saved: boolean) => void;
}

interface SaveRowProps extends SaveState {
  recipeId: string;
}

/** First row of the "Save to" sheet: ticked while the recipe is in the viewer's saved recipes. */
export const SaveRow: FC<SaveRowProps> = ({ recipeId, saved, onChanged }) => {
  const { t } = useTranslation("community");
  const { isSaved, isPending, toggle } = useRecipeSaved(recipeId, saved, onChanged);
  return (
    <Checkbox className="checkbox--option" isSelected={isSaved} isDisabled={isPending} onChange={() => void toggle()}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <Bookmark className="text-accent-ink size-5 shrink-0" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title">{t("addToCollection.saveRecipe")}</span>
          <span className="hint">{t("addToCollection.saveHint")}</span>
        </span>
      </Checkbox.Content>
    </Checkbox>
  );
};
