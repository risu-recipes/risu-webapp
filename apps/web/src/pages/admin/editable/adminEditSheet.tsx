import type { FC, FormEvent, PropsWithChildren } from "react";
import { Button, Form } from "@heroui/react";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";

interface AdminEditSheetProps {
  title: string;
  formId: string;
  isPending: boolean;
  saveLabel: string;
  /** The delete button; only for an existing item */
  deleteLabel?: string;
  onDelete: () => void;
  /** Answers whether it was saved; the sheet closes then */
  onSave: () => Promise<boolean>;
  onClose: () => void;
}

/** The dialog around the fields of a category or a label: form, delete (existing item only), cancel and save. */
export const AdminEditSheet: FC<PropsWithChildren<AdminEditSheetProps>> = ({ title, formId, isPending, saveLabel, deleteLabel, onDelete, onSave, onClose, children }) => {
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    if (await onSave()) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={title}>
      <ResponsiveDialog.Body>
        <Form id={formId} className="flex flex-col gap-5" onSubmit={handleSubmit}>
          {children}
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {deleteLabel && (
          <Button variant="danger-soft" className="me-auto" onPress={onDelete}>
            {deleteLabel}
          </Button>
        )}
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={formId} variant="primary" isPending={isPending}>
          {saveLabel}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
