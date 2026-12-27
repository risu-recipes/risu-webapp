import type { FC } from "react";
import { Card, ToggleButton } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useRecipeSaved } from "./useRecipeSaved";

export interface SaveState {
  saved: boolean;
  onChanged: (saved: boolean) => void;
}

interface SaveRowProps extends SaveState {
  recipeId: string;
}

export const SaveRow: FC<SaveRowProps> = ({ recipeId, saved, onChanged }) => {
  const { t } = useTranslation("community");
  const id = useId();
  const { isSaved, isPending, toggle } = useRecipeSaved(recipeId, saved, onChanged);
  return (
    <Card className="list-card">
      {/* Disabling would drop keyboard focus */}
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
