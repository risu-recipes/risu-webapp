import type { FC } from "react";
import {
  AlertDialog,
  Button,
  Input,
  Label,
  TextField,
} from "@heroui/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

interface DeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void | Promise<void>;
  input?: string;
  title?: string;
  description?: string;
}

export const DeleteDialog: FC<DeleteDialogProps> = ({
  isOpen,
  onClose,
  onDelete,
  input,
  title,
  description,
}) => {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState("");
  const [isPending, setIsPending] = useState(false);

  const isInputCorrect = input ? inputValue === input : true;

  const handleDelete = useCallback(async () => {
    setIsPending(true);
    try {
      await onDelete();
    } finally {
      setIsPending(false);
    }
    setInputValue("");
    onClose();
  }, [onClose, onDelete]);

  return (
    <AlertDialog.Backdrop
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>{title ?? t("actions.delete")}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">
            <p>{description ?? t("deleteDialog.description")}</p>
            {input && (
              <TextField value={inputValue} onChange={setInputValue}>
                <Label className="sr-only">{t("deleteDialog.confirmLabel")}</Label>
                <Input placeholder={t("deleteDialog.confirmPlaceholder", { text: input })} />
              </TextField>
            )}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={onClose}>
              {t("actions.cancel")}
            </Button>
            <Button
              variant="danger"
              isDisabled={!isInputCorrect}
              isPending={isPending}
              onPress={handleDelete}
            >
              {t("actions.delete")}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
