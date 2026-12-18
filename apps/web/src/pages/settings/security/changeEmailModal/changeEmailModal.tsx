import type { FC, FormEvent } from "react";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changeEmail } from "../../../../api/auth";
import { isApiRequestError } from "../../../../api/client";
import { EmailField } from "../../../../components/emailField/emailField";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { useAuth } from "../../../../contexts/authContext";
import { useInstance } from "../../../../hooks/useInstance";
import { i18n } from "../../../../i18n/i18n";
import { hasErrors, validateEmailChange } from "../../../../utils/validation";
import { AccountDialog } from "../accountDialog/accountDialog";
import { useAccountUpdate } from "../accountDialog/useAccountUpdate";

interface ChangeEmailModalProps {
  /** The account has a password to ask for; otherwise a recent sign-in proves it is the owner */
  hasPassword: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_ERRORS = { email: "", password: "" };

export const ChangeEmailModal: FC<ChangeEmailModalProps> = ({
  hasPassword,
  isOpen,
  onOpenChange,
}) => {
  const { t } = useTranslation("settings");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useAccountUpdate();
  const { instance } = useInstance();
  const { refresh } = useAuth();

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

    let code: string | undefined;
    const error = await run(async () => {
      try {
        await changeEmail(newEmail, hasPassword ? currentPassword : undefined);
      } catch (failure) {
        code = isApiRequestError(failure) ? failure.code : undefined;
        throw failure;
      }
    });
    if (error) {
      // A wrong password belongs to its field
      setErrors(hasPassword && code === "WRONG_PASSWORD" ? { ...NO_ERRORS, password: error } : { ...NO_ERRORS, email: error });
      return;
    }
    handleOpenChange(false);
    // Without mail the address changed already, so the screen shows it at once
    void refresh();
    // With mail set up the new address is confirmed by a link first; without, it changes at once
    toast.success(t(instance?.emailEnabled ? "changeEmail.sent" : "changeEmail.updated"), {
      description: t(instance?.emailEnabled ? "changeEmail.sentDescription" : "changeEmail.updatedDescription"),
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
        onChange={setNewEmail}
        error={errors.email}
      />
      {hasPassword && (
        <PasswordField
          label={t("accountDialog.currentPassword")}
          value={currentPassword}
          onChange={setCurrentPassword}
          error={errors.password}
          autoComplete="current-password"
        />
      )}
    </AccountDialog>
  );
};
