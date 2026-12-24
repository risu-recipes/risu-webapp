import type { FC, FormEvent } from "react";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changeEmail } from "@/api/auth";
import { EmailField } from "@/components/fields/emailField/emailField";
import { PasswordField } from "@/components/fields/passwordField/passwordField";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { i18n } from "@/i18n/i18n";
import { hasErrors, validateEmailChange } from "@/utils/validation";
import { AccountDialog } from "../accountDialog/accountDialog";
import { clearingError, useAccountUpdate, WRONG_PASSWORD_CODES } from "../accountDialog/useAccountUpdate";

interface ChangeEmailModalProps {
  /** The account has a password to ask for; otherwise a recent sign-in proves it is the owner */
  hasPassword: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_ERRORS = { email: "", password: "" };
const EMAIL_CODES = ["INVALID_EMAIL", "USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"];

export const ChangeEmailModal: FC<ChangeEmailModalProps> = ({
  hasPassword,
  isOpen,
  onOpenChange,
}) => {
  const { t } = useTranslation("settings");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useAccountUpdate({ email: EMAIL_CODES, ...(hasPassword && { password: WRONG_PASSWORD_CODES }) });
  const { instance } = useInstance();
  const { user, refresh } = useAuth();

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setNewEmail("");
      setCurrentPassword("");
      setErrors(NO_ERRORS);
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    const next = { ...NO_ERRORS, ...validateEmailChange(newEmail) };
    if (hasPassword && !currentPassword) next.password = i18n.t("common:validation.currentPasswordRequired");
    setErrors(next);
    if (hasErrors(next)) return;

    const outcome = await run(() => changeEmail(newEmail, hasPassword ? currentPassword : undefined));
    if (!outcome.done) {
      if (outcome.field) setErrors({ ...NO_ERRORS, [outcome.field]: outcome.message });
      return;
    }
    handleOpenChange(false);
    // Without mail the address changed already, so the screen shows it at once
    void refresh();
    if (!instance?.emailEnabled) {
      toast.success(t("changeEmail.updated"), { description: t("changeEmail.updatedDescription") });
      return;
    }
    // A confirmed address is asked first, and its link then sends the one to the new address
    toast.success(t("changeEmail.sent"), {
      description: user?.emailVerified ? t("changeEmail.sentToOld", { email: user.email }) : t("changeEmail.sentDescription"),
    });
  };

  return (
    <AccountDialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      title={t("changeEmail.title")}
      submitLabel={t("changeEmail.submit")}
      formId="change-email-form"
      isPending={isPending}
      onSubmit={handleSubmit}
    >
      <EmailField
        label={t("changeEmail.newEmail")}
        value={newEmail}
        onChange={clearingError("email", setNewEmail, setErrors)}
        error={errors.email}
      />
      {hasPassword && (
        <PasswordField
          label={t("accountDialog.currentPassword")}
          value={currentPassword}
          onChange={clearingError("password", setCurrentPassword, setErrors)}
          error={errors.password}
          autoComplete="current-password"
        />
      )}
    </AccountDialog>
  );
};
