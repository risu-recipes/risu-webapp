import type { FC } from "react";
import type { SaveState } from "./saveRow";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { AddToCollectionContent } from "./addToCollectionContent";

interface AddToCollectionSheetProps {
  recipeId: string;
  /** For someone else's saveable recipe: the sheet becomes "Save to" */
  save?: SaveState;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const AddToCollectionSheet: FC<AddToCollectionSheetProps> = ({ recipeId, save, isOpen, onOpenChange }) => {
  const { t } = useTranslation("community");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={save ? t("addToCollection.saveTitle") : t("addToCollection.title")}>
      {isOpen && <AddToCollectionContent recipeId={recipeId} save={save} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};
