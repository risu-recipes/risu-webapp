import type { FC, PropsWithChildren, ReactNode } from "react";
import { AlertDialog, Button, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface ExtraAction {
  label: string;
  onPress: () => void;
  variant?: "tertiary" | "danger-soft";
}

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  confirmLabel?: string;
  onConfirm?: () => void | Promise<void>;
  isPending?: boolean;
  /**
   * The dialog cannot be left while the action runs, for actions that go on for everybody whatever this page
   * does
   */
  staysWhilePending?: boolean;
  status?: "danger" | "warning" | "accent";
  icon?: ReactNode;
  confirmVariant?: "primary" | "danger";
  cancelLabel?: string;
  typedName?: string;
  extraAction?: ExtraAction;
}

export const ConfirmDialog: FC<PropsWithChildren<ConfirmDialogProps>> = ({
  isOpen,
  onClose,
  title,
  confirmLabel,
  onConfirm,
  isPending,
  staysWhilePending = false,
  status = "danger",
  icon,
  confirmVariant,
  cancelLabel,
  typedName,
  extraAction,
  children,
}) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");

  // A typed name never survives the dialog closing
  if (!isOpen && typed !== "") setTyped("");

  // Phones begin a field with a capital letter, so the case is ignored
  const isTypedCorrect = !typedName || typed.trim().toLowerCase() === typedName.trim().toLowerCase();
  const mustStay = staysWhilePending && isPending;
  return (
    <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={(open) => !open && !mustStay && onClose()}>
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status={status}>{icon}</AlertDialog.Icon>
            <AlertDialog.Heading>{title}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">
            {children}
            {typedName && (
              <TextField value={typed} onChange={setTyped}>
                <Label>{t("deleteDialog.typeToConfirm", { text: typedName })}</Label>
                <Input autoCapitalize="none" autoComplete="off" />
              </TextField>
            )}
          </AlertDialog.Body>
          <AlertDialog.Footer className="flex-wrap">
            <Button variant="tertiary" isDisabled={mustStay} onPress={onClose}>
              {cancelLabel ?? t("actions.cancel")}
            </Button>
            {extraAction && (
              <Button variant={extraAction.variant ?? "tertiary"} onPress={extraAction.onPress}>
                {extraAction.label}
              </Button>
            )}
            {confirmLabel && onConfirm && (
              <Button variant={confirmVariant ?? (status === "accent" ? "primary" : "danger")} isDisabled={!isTypedCorrect} isPending={isPending} onPress={() => void onConfirm()}>
                {confirmLabel}
              </Button>
            )}
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
