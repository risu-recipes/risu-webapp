import type { FC, FormEvent, PropsWithChildren } from "react";
import { Button, Form } from "@heroui/react";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";

interface AccountDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  /** Used to connect the footer's submit button to the form in the body. */
  formId: string;
  isPending: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

/** Dialog with a form body and a Cancel / submit footer. */
export const AccountDialog: FC<PropsWithChildren<AccountDialogProps>> = ({
  isOpen,
  onOpenChange,
  title,
  submitLabel,
  formId,
  isPending,
  onSubmit,
  children,
}) => {
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title}>
      <ResponsiveDialog.Body>
        <Form id={formId} className="flex flex-col gap-3" validationBehavior="aria" onSubmit={onSubmit}>
          {children}
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button type="submit" form={formId} variant="primary" isPending={isPending}>
          {submitLabel}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
