import type { FC } from "react";
import { FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface DisplayNameFieldProps {
  value: string;
  onChange: (value: string) => void;
  error: string;
}

/** The name a person shows to others, asked at sign-up and in the first setup. */
export const DisplayNameField: FC<DisplayNameFieldProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation("auth");
  return (
    <TextField fullWidth value={value} onChange={onChange} isInvalid={!!error} autoComplete="name">
      <Label>{t("fields.name")}</Label>
      <Input placeholder={t("fields.namePlaceholder")} />
      <FieldError>{error}</FieldError>
    </TextField>
  );
};
