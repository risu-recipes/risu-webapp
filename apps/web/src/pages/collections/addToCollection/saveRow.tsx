import type { FC } from "react";
import { Card, ToggleButton } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useId } from "react";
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

/** Top card of the "Save to" sheet: a toggle whose bookmark is filled while the recipe is in the viewer's saved recipes. */
export const SaveRow: FC<SaveRowProps> = ({ recipeId, saved, onChanged }) => {
  const { t } = useTranslation("community");
  const id = useId();
  const { isSaved, isPending, toggle } = useRecipeSaved(recipeId, saved, onChanged);
  return (
    <Card className="list-card">
      {/* Not disabled while it saves, which would take the keyboard focus away */}
      <ToggleButton
        variant="ghost"
        className="save-row"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-hint`}
        isSelected={isSaved}
        onChange={() => !isPending && void toggle()}
      >
        <Bookmark fill={isSaved ? "currentColor" : "none"} aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span id={`${id}-title`} className="row-title">{t("addToCollection.saveRecipe")}</span>
          <span id={`${id}-hint`} className="hint">{t(isSaved ? "addToCollection.savedHint" : "addToCollection.saveHint")}</span>
        </span>
      </ToggleButton>
    </Card>
  );
};
