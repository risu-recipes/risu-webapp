import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PasswordField } from "../passwordField/passwordField";

interface NewPasswordFieldsProps {
  password: string;
  onPasswordChange: (password: string) => void;
  confirmPassword: string;
  onConfirmPasswordChange: (password: string) => void;
  errors: { password: string; confirmPassword: string };
  /** For an account that has a password already: the labels say that it is a new one */
  isReset?: boolean;
}

/** Choosing a password: the password with what it needs, and the same again against typos. */
export const NewPasswordFields: FC<NewPasswordFieldsProps> = ({ password, onPasswordChange, confirmPassword, onConfirmPasswordChange, errors, isReset }) => {
  const { t } = useTranslation("auth");
  return (
    <>
      <PasswordField
        label={isReset ? t("resetPassword.newPassword") : t("fields.password")}
        value={password}
        onChange={onPasswordChange}
        error={errors.password}
        autoComplete="new-password"
        description={t("fields.passwordHint")}
      />
      <PasswordField
        label={isReset ? t("resetPassword.confirmPassword") : t("fields.confirmPassword")}
        placeholder={isReset ? undefined : t("fields.confirmPasswordPlaceholder")}
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />
    </>
  );
};
