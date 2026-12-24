import type { FC, FormEvent, ReactNode } from "react";
import { Button, FieldError, Form, Input, Label, TextArea, TextField } from "@heroui/react";
import { maxCollectionDescriptionLength, maxCollectionNameLength } from "@risu/shared/collection";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";

const FORM_ID = "collection-form";

interface CollectionFormSheetProps {
  title: string;
  submitLabel: string;
  initial?: { name: string; description: string };
  isPending: boolean;
  /** Answers whether it worked; the sheet closes then */
  onSubmit: (values: { name: string; description: string }) => Promise<boolean>;
  onClose: () => void;
  /** More fields below the description (the picture, when editing) */
  children?: ReactNode;
}

/** Name and description of a collection, for a new one and for editing (with its picture then). */
export const CollectionFormSheet: FC<CollectionFormSheetProps> = ({ title, submitLabel, initial, isPending, onSubmit, onClose, children }) => {
  const { t } = useTranslation(["community", "common"]);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    if (await onSubmit({ name: name.trim(), description: description.trim() })) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={title}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField fullWidth isRequired autoFocus maxLength={maxCollectionNameLength} value={name} onChange={setName} validate={(value) => (value.trim() ? null : t("newSheet.nameRequired"))}>
            <Label>{t("newSheet.name")}</Label>
            <Input placeholder={t("newSheet.namePlaceholder")} />
            <FieldError />
          </TextField>
          <TextField fullWidth maxLength={maxCollectionDescriptionLength} value={description} onChange={setDescription}>
            <Label>{t("newSheet.description")}</Label>
            <TextArea rows={3} placeholder={t("newSheet.descriptionPlaceholder")} />
          </TextField>
          {children}
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>{submitLabel}</Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
