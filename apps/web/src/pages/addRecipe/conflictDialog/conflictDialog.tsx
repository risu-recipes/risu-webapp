import type { FC } from "react";
import { AlertDialog, Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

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
    <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={(open) => !open && onKeepEditing()}>
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status="warning" />
            <AlertDialog.Heading>{t("conflict.title")}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p>{t("conflict.description")}</p>
          </AlertDialog.Body>
          <AlertDialog.Footer className="flex-wrap">
            <Button variant="tertiary" onPress={onKeepEditing}>
              {t("conflict.keep")}
            </Button>
            <Button variant="danger-soft" onPress={onDiscard}>
              {t("conflict.discard")}
            </Button>
            <Button variant="primary" isPending={isSaving} onPress={onOverwrite}>
              {t("conflict.overwrite")}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
