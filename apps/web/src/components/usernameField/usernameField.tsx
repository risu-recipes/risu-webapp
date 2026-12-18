import type { FC } from "react";
import type { UsernameInput } from "../../hooks/useUsernameInput";
import { Description, FieldError, InputGroup, Label, TextField } from "@heroui/react";
import { maxUsernameLength, minUsernameLength } from "@risu/shared/username";
import { useTranslation } from "react-i18next";

interface UsernameFieldProps {
  input: UsernameInput;
  /** Help under the field; defaults to what the username is for */
  description?: string;
}

/** The username with an "@" in front and a live check whether it is taken. */
export const UsernameField: FC<UsernameFieldProps> = ({ input, description }) => {
  const { t } = useTranslation();
  return (
    <TextField fullWidth value={input.value} onChange={input.setValue} isInvalid={!!input.error} autoComplete="username">
      <Label>{t("username.label")}</Label>
      <InputGroup fullWidth>
        <InputGroup.Prefix>@</InputGroup.Prefix>
        <InputGroup.Input placeholder={t("username.placeholder")} autoCapitalize="none" spellCheck={false} />
      </InputGroup>
      <Description>{description ?? t("username.hint")}</Description>
      <FieldError>{input.error && t(`username.errors.${input.error}`, { min: minUsernameLength, max: maxUsernameLength })}</FieldError>
    </TextField>
  );
};
