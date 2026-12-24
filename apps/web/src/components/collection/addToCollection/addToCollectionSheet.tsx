import type { FC } from "react";
import type { SaveState } from "./saveRow";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { AddToCollectionContent } from "./addToCollectionContent";

interface AddToCollectionSheetProps {
  recipeId: string;
  /** Given for someone else's recipe the viewer can save: the sheet is then "Save to" with a card for My recipes on top. */
  save?: SaveState;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** Sheet from the recipe page: tick the collections the recipe belongs in (and, with `save`, whether it is saved), or start a new collection. */
export const AddToCollectionSheet: FC<AddToCollectionSheetProps> = ({ recipeId, save, isOpen, onOpenChange }) => {
  const { t } = useTranslation("community");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={save ? t("addToCollection.saveTitle") : t("addToCollection.title")}>
      {isOpen && <AddToCollectionContent recipeId={recipeId} save={save} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};
