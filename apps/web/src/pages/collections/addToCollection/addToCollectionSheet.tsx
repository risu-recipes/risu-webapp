import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { AddToCollectionContent } from "./addToCollectionContent";

interface AddToCollectionSheetProps {
  recipeId: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** Sheet from the recipe's menu: tick the collections the recipe belongs in, or start a new one. */
export const AddToCollectionSheet: FC<AddToCollectionSheetProps> = ({ recipeId, isOpen, onOpenChange }) => {
  const { t } = useTranslation("community");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("addToCollection.title")}>
      {isOpen && <AddToCollectionContent recipeId={recipeId} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};
