import type { FC } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../confirmDialog/confirmDialog";

interface DeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void | Promise<void>;
  /** Text the person has to type before deleting */
  typedName?: string;
  title?: string;
  description?: string;
  /** The words of the button, when nothing is deleted but only taken off a list */
  confirmLabel?: string;
}

/** Asks before deleting something; closes once it is deleted. */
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
