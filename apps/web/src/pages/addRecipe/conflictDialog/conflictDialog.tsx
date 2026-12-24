import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface ConflictDialogProps {
  isOpen: boolean;
  isSaving: boolean;
  onKeepEditing: () => void;
  onOverwrite: () => void;
  onDiscard: () => void;
}

/** The recipe was saved elsewhere while it was edited here: save over it, or drop this draft and see the newer one. */
export const ConflictDialog: FC<ConflictDialogProps> = ({ isOpen, isSaving, onKeepEditing, onOverwrite, onDiscard }) => {
  const { t } = useTranslation("editor");
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onKeepEditing}
      title={t("conflict.title")}
      status="warning"
      cancelLabel={t("conflict.keep")}
      extraAction={{ label: t("conflict.discard"), onPress: onDiscard, variant: "danger-soft" }}
      confirmLabel={t("conflict.overwrite")}
      confirmVariant="primary"
      onConfirm={onOverwrite}
      isPending={isSaving}
    >
      <p>{t("conflict.description")}</p>
    </ConfirmDialog>
  );
};
