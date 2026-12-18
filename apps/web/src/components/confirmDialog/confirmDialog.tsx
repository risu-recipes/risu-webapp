import type { FC, PropsWithChildren } from "react";
import { AlertDialog, Button } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** Without it the dialog only explains and offers to close */
  confirmLabel?: string;
  onConfirm?: () => void | Promise<void>;
  isPending?: boolean;
  status?: "danger" | "accent";
}

/** Asks before something that is hard to take back; the body says what happens. */
export const ConfirmDialog: FC<PropsWithChildren<ConfirmDialogProps>> = ({ isOpen, onClose, title, confirmLabel, onConfirm, isPending, status = "danger", children }) => {
  const { t } = useTranslation();
  return (
    <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status={status} />
            <AlertDialog.Heading>{title}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">{children}</AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={onClose}>
              {t("actions.cancel")}
            </Button>
            {confirmLabel && onConfirm && (
              <Button variant={status === "danger" ? "danger" : "primary"} isPending={isPending} onPress={() => void onConfirm()}>
                {confirmLabel}
              </Button>
            )}
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
