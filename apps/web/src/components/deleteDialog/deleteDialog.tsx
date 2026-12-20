import type { FC } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../confirmDialog/confirmDialog";

interface DeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void | Promise<void>;
  /** Text the person has to type before deleting */
  input?: string;
  title?: string;
  description?: string;
}

/** Asks before deleting something; closes once it is deleted. */
export const DeleteDialog: FC<DeleteDialogProps> = ({ isOpen, onClose, onDelete, input, title, description }) => {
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
    <ConfirmDialog isOpen={isOpen} onClose={onClose} title={title ?? t("actions.delete")} confirmLabel={t("actions.delete")} onConfirm={handleDelete} isPending={isPending} typedName={input}>
      <p>{description ?? t("deleteDialog.description")}</p>
    </ConfirmDialog>
  );
};
