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
  /** Without it the dialog only explains and offers to close */
  confirmLabel?: string;
  onConfirm?: () => void | Promise<void>;
  isPending?: boolean;
  /** Cannot be left while the action runs: for one that goes on for everybody, whatever this page does */
  staysWhilePending?: boolean;
  /** The look of the icon: "danger" is red, "warning" is amber, "accent" is neutral */
  status?: "danger" | "warning" | "accent";
  /** Another icon than the status's own, in the status's colours */
  icon?: ReactNode;
  /** The confirm button follows the status (red unless "accent") unless set here */
  confirmVariant?: "primary" | "danger";
  /** Replaces "Cancel" */
  cancelLabel?: string;
  /** The text the person has to type before confirming (a title, an email) */
  typedName?: string;
  /** A third button between cancel and confirm */
  extraAction?: ExtraAction;
}

/** Asks before something that is hard to take back; the body says what happens. */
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

  // Phones begin a field with a capital letter; that is no reason to refuse it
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
