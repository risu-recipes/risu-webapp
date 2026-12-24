import type { FC } from "react";
import { Description, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface EmailFieldProps {
  value: string;
  onChange: (value: string) => void;
  error: string;
  /** Defaults to "Email" in the app language. */
  label?: string;
  /** The address is fixed (an invite is for one address); shown, not editable */
  isReadOnly?: boolean;
  description?: string;
}

export const EmailField: FC<EmailFieldProps> = ({
  value,
  onChange,
  error,
  label,
  isReadOnly,
  description,
}) => {
  const { t } = useTranslation();
  return (
    <TextField
      fullWidth
      type="email"
      value={value}
      onChange={onChange}
      isInvalid={!!error}
      autoComplete="email"
      isReadOnly={isReadOnly}
    >
      <Label>{label ?? t("fields.email")}</Label>
      <Input placeholder={t("fields.emailPlaceholder")} />
      {description && <Description>{description}</Description>}
      <FieldError>{error}</FieldError>
    </TextField>
  );
};
