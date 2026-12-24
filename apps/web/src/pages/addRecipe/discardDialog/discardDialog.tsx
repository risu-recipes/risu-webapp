import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface DiscardDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDiscard: () => void;
  /** What would be lost; the recipe's changes when left out */
  what?: "description" | "ingredient";
}

/** Asks before leaving the editor, or the sheet of an ingredient, with unsaved changes. */
export const DiscardDialog: FC<DiscardDialogProps> = ({ isOpen, onOpenChange, onDiscard, what = "description" }) => {
  const { t } = useTranslation("editor");
  return (
    <ConfirmDialog isOpen={isOpen} onClose={() => onOpenChange(false)} title={t("discard.title")} status="warning" cancelLabel={t("discard.keep")} confirmLabel={t("discard.confirm")} onConfirm={onDiscard}>
      <p>{t(`discard.${what}`)}</p>
    </ConfirmDialog>
  );
};
