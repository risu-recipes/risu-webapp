import type { FC } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../confirmDialog/confirmDialog";

interface DeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void | Promise<void>;
  typedName?: string;
  title?: string;
  description?: string;
  /** The button's words, for when something is only taken off a list and not deleted */
  confirmLabel?: string;
}

export const DeleteDialog: FC<DeleteDialogProps> = ({ isOpen, onClose, onDelete, typedName, title, description, confirmLabel }) => {
  const { t } = useTranslation();
  const [isPending, setIsPending] = useState(false);

  const handleDelete = useCallback(async () => {
    setIsPending(true);
    try {
      await onDelete();
    } finally {
      setIsPending(false);
    }
    onClose();
  }, [onClose, onDelete]);

  return (
    <ConfirmDialog isOpen={isOpen} onClose={onClose} title={title ?? t("actions.delete")} confirmLabel={confirmLabel ?? t("actions.delete")} onConfirm={handleDelete} isPending={isPending} typedName={typedName}>
      <p>{description ?? t("deleteDialog.description")}</p>
    </ConfirmDialog>
  );
};
