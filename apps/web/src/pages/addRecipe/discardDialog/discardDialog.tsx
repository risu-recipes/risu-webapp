import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";

interface DiscardDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDiscard: () => void;
}

/** Asks before leaving the editor with unsaved changes. */
export const DiscardDialog: FC<DiscardDialogProps> = ({ isOpen, onOpenChange, onDiscard }) => {
  const { t } = useTranslation("editor");
  return (
    <ConfirmDialog isOpen={isOpen} onClose={() => onOpenChange(false)} title={t("discard.title")} status="warning" cancelLabel={t("discard.keep")} confirmLabel={t("discard.confirm")} onConfirm={onDiscard}>
      <p>{t("discard.description")}</p>
    </ConfirmDialog>
  );
};
