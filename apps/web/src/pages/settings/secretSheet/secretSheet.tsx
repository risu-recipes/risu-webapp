import type { FC, FormEvent, ReactNode } from "react";
import { Button, Form } from "@heroui/react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";

interface SecretSheetProps {
  /** Title of the form step */
  title: string;
  /** Title of the step that shows the secret */
  revealTitle: string;
  submitLabel: string;
  /** The warning that the secret is not shown again */
  warning: string;
  /** Something of the sheet is running, the form or an action of `after` */
  isPending: boolean;
  isSubmitDisabled?: boolean;
  /** The secret (or what holds it); while it is set the sheet shows it instead of the form */
  reveal: ReactNode | null;
  /** Sends the form; the page sets `reveal` when the secret was made */
  onSubmit: () => void | Promise<void>;
  onClose: () => void;
  /** The fields of the form step */
  children?: ReactNode;
  /** More content of the form step below the form (actions, history), outside of it */
  after?: ReactNode;
}

/**
 * Sheet that makes something with a secret (API key, MCP client key, webhook): the form first, and in the same
 * sheet, once it is made, the secret to copy with a Done button.
 */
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
    // The secret is shown only this once, so a tap beside the sheet, a swipe or Escape does not close it: only Done does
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
