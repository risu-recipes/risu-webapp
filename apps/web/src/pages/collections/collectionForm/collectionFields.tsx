import type { FC } from "react";
import { FieldError, Input, Label, TextArea, TextField } from "@heroui/react";
import { maxCollectionDescriptionLength, maxCollectionNameLength } from "@risu/shared/collection";
import { useTranslation } from "react-i18next";

interface CollectionFieldsProps {
  name: string;
  description: string;
  onChange: (changes: { name?: string; description?: string }) => void;
  autoFocus?: boolean;
}

/** Name and description of a collection, for a new one and in edit mode. */
export const CollectionFields: FC<CollectionFieldsProps> = ({ name, description, onChange, autoFocus }) => {
  const { t } = useTranslation("community");
  return (
    <>
      <TextField fullWidth isRequired autoFocus={autoFocus} maxLength={maxCollectionNameLength} value={name} onChange={(value) => onChange({ name: value })} validate={(value) => (value.trim() ? null : t("newSheet.nameRequired"))}>
        <Label>{t("newSheet.name")}</Label>
        <Input placeholder={t("newSheet.namePlaceholder")} />
        <FieldError />
      </TextField>
      <TextField fullWidth maxLength={maxCollectionDescriptionLength} value={description} onChange={(value) => onChange({ description: value })}>
        <Label>{t("newSheet.description")}</Label>
        <TextArea rows={3} placeholder={t("newSheet.descriptionPlaceholder")} />
      </TextField>
    </>
  );
};
