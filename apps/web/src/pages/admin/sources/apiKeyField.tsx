import type { FC } from "react";
import { Description, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface ApiKeyFieldProps {
  value: string;
  onChange: (value: string) => void;
  hint: string;
  error?: string;
  /** Shows dots in the empty field */
  hasKey?: boolean;
}

/** Not a password field: browsers would offer to fill in or keep the password of this server */
export const ApiKeyField: FC<ApiKeyFieldProps> = ({ value, onChange, hint, error, hasKey }) => {
  const { t } = useTranslation("sources");
  return (
    <TextField fullWidth value={value} onChange={onChange} isInvalid={!!error} autoComplete="off">
      <Label>{t("apiKey")}</Label>
      <Input placeholder={hasKey ? "\u2022".repeat(12) : undefined} autoCapitalize="none" spellCheck="false" />
      <Description>{hint}</Description>
      <FieldError>{error}</FieldError>
    </TextField>
  );
};
