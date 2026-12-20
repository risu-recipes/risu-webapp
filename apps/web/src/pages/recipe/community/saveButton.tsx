import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AddToCollectionSheet } from "../../collections/addToCollection/addToCollectionSheet";

interface SaveButtonProps {
  recipe: Recipe;
  onChanged: () => void;
}

/** Bookmark in the recipe's header, filled while the viewer has saved the recipe; it opens the "Save to" sheet. */
export const SaveButton: FC<SaveButtonProps> = ({ recipe, onChanged }) => {
  const { t } = useTranslation("community");
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button isIconOnly variant="secondary" aria-label={t("addToCollection.saveTitle")} aria-haspopup="dialog" onPress={() => setIsOpen(true)}>
        <Bookmark className="text-accent-ink" fill={recipe.saved ? "currentColor" : "none"} />
      </Button>
      <AddToCollectionSheet recipeId={recipe.id} save={{ saved: recipe.saved, onChanged }} isOpen={isOpen} onOpenChange={setIsOpen} />
    </>
  );
};
