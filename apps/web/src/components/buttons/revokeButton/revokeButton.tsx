import type { FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface RevokeButtonProps {
  /** The button text, also the confirm button of the dialog */
  label: string;
  /** Names the button where the row has no visible name (a list across recipes) */
  ariaLabel?: string;
  title: string;
  text: string;
  isDisabled: boolean;
  onRevoke: () => void | Promise<void>;
}

/** The small red button of a row that takes back an invite or a link; it asks before it acts. */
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
