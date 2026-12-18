import type { FC } from "react";
import { AlertDialog, Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface DiscardDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDiscard: () => void;
}

/** Asks before leaving the editor with unsaved changes. */
export const DiscardDialog: FC<DiscardDialogProps> = ({ isOpen, onOpenChange, onDiscard }) => {
  const { t } = useTranslation("editor");
  return (
    <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status="warning" />
            <AlertDialog.Heading>{t("discard.title")}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p>{t("discard.description")}</p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={() => onOpenChange(false)}>
              {t("discard.keep")}
            </Button>
            <Button variant="danger" onPress={onDiscard}>
              {t("discard.confirm")}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
