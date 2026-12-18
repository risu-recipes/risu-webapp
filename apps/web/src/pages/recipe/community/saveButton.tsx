import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRecipeCommunity } from "./useRecipeCommunity";

interface SaveButtonProps {
  recipe: Recipe;
  onChanged: () => void;
}

/** Bookmark in the recipe's header: filled while the viewer has saved the recipe. */
export const SaveButton: FC<SaveButtonProps> = ({ recipe, onChanged }) => {
  const { t } = useTranslation("recipe");
  const { isPending, toggleSaved } = useRecipeCommunity(recipe, onChanged);
  return (
    <Button
      isIconOnly
      variant="secondary"
      isPending={isPending}
      aria-label={recipe.saved ? t("community.unsave") : t("community.save")}
      aria-pressed={recipe.saved}
      onPress={() => void toggleSaved()}
    >
      <Bookmark className="text-accent-ink" fill={recipe.saved ? "currentColor" : "none"} />
    </Button>
  );
};
