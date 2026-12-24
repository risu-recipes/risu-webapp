import type { FC, PropsWithChildren } from "react";
import type { RecipeView } from "../../hooks/useRecipeView";
import { Button } from "@heroui/react";
import { LayoutGrid, List } from "lucide-react";
import { useTranslation } from "react-i18next";

interface RecipeListLineProps {
  view: RecipeView;
  onViewChange: (view: RecipeView) => void;
}

/** The line above a list of recipes ("51 recipes · newest first"), with the button that switches between cards and a list. */
export const RecipeListLine: FC<PropsWithChildren<RecipeListLineProps>> = ({ view, onViewChange, children }) => {
  const { t } = useTranslation("common");
  const isCards = view === "cards";
  return (
    <div className="flex items-center gap-2">
      <p className="text-muted min-w-0 flex-1 text-xs">{children}</p>
      {/* A full tap target that takes no more room than the line of text */}
      <Button isIconOnly variant="ghost" className="-my-3 -me-2.5" aria-label={t(isCards ? "recipeView.showList" : "recipeView.showCards")} onPress={() => onViewChange(isCards ? "list" : "cards")}>
        {isCards ? <List /> : <LayoutGrid />}
      </Button>
    </div>
  );
};
