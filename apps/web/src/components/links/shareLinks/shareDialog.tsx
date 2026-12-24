import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ShareLinks } from "./shareLinks";

interface ShareDialogProps {
  recipeId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The recipe's share links in a sheet of their own, opened from the recipe's actions. */
export const ShareDialog: FC<ShareDialogProps> = ({ recipeId, isOpen, onOpenChange }) => {
  const { t } = useTranslation("sharing");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("sheet.title")}>
      <ResponsiveDialog.Body>
        <ShareLinks recipeId={recipeId} />
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
