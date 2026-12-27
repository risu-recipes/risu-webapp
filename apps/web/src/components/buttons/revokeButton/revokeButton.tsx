import type { FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface RevokeButtonProps {
  /** Also the dialog's confirm button */
  label: string;
  /** For rows without a visible name */
  ariaLabel?: string;
  title: string;
  text: string;
  isDisabled: boolean;
  onRevoke: () => void | Promise<void>;
}

export const RevokeButton: FC<RevokeButtonProps> = ({ label, ariaLabel, title, text, isDisabled, onRevoke }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const confirm = async () => {
    setIsPending(true);
    try {
      await onRevoke();
    } finally {
      setIsPending(false);
      setIsOpen(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="danger-soft" isDisabled={isDisabled} aria-label={ariaLabel} onPress={() => setIsOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog isOpen={isOpen} onClose={() => setIsOpen(false)} title={title} confirmLabel={label} isPending={isPending} onConfirm={confirm}>
        <p>{text}</p>
      </ConfirmDialog>
    </>
  );
};
