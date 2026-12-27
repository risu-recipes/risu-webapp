import type { FC, FormEvent, ReactNode } from "react";
import { Button, Form } from "@heroui/react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";

interface SecretSheetProps {
  title: string;
  revealTitle: string;
  submitLabel: string;
  warning: string;
  /** Something of the sheet is running, the form or an action of `after` */
  isPending: boolean;
  isSubmitDisabled?: boolean;
  /** While set, the sheet shows it instead of the form */
  reveal: ReactNode | null;
  onSubmit: () => void | Promise<void>;
  onClose: () => void;
  children?: ReactNode;
  after?: ReactNode;
}

export const SecretSheet: FC<SecretSheetProps> = ({ title, revealTitle, submitLabel, warning, isPending, isSubmitDisabled, reveal, onSubmit, onClose, children, after }) => {
  const { t } = useTranslation("integrations");
  const formId = useId();
  const sendingRef = useRef(false);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending || sendingRef.current) return;
    sendingRef.current = true;
    setIsSending(true);
    try {
      await onSubmit();
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const showsSecret = reveal !== null;
  return (
    // The secret shows only once, so only Done closes: not an outside tap, swipe or Escape
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && !showsSecret && onClose()} title={showsSecret ? revealTitle : title}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        {showsSecret ? (
          <>
            <p className="text-danger text-sm">{warning}</p>
            {reveal}
          </>
        ) : (
          <>
            <Form id={formId} className="flex flex-col gap-4" validationBehavior="aria" onSubmit={handleSubmit}>
              {children}
            </Form>
            {after}
          </>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {showsSecret ? (
          <Button variant="primary" onPress={onClose}>
            {t("done")}
          </Button>
        ) : (
          <>
            <ResponsiveDialog.Cancel onPress={onClose} />
            <Button type="submit" form={formId} variant="primary" isPending={isSending} isDisabled={isSubmitDisabled || (isPending && !isSending)}>
              {submitLabel}
            </Button>
          </>
        )}
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
