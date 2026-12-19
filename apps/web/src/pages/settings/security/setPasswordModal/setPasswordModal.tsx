import type { FC, FormEvent } from "react";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { setPassword } from "../../../../api/me";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { validatePassword, validatePasswordConfirmation } from "../../../../utils/validation";
import { AccountDialog } from "../accountDialog/accountDialog";
import { clearingError, useAccountUpdate, WEAK_PASSWORD_CODES } from "../accountDialog/useAccountUpdate";

interface SetPasswordModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** After the password was added, so the page shows "change password" from now on */
  onSet: () => void;
}

const NO_ERRORS = { new: "", confirm: "" };

/** Adds a password to an account that signs in through a provider only (the server asks for a recent sign-in). */
export const SetPasswordModal: FC<SetPasswordModalProps> = ({ isOpen, onOpenChange, onSet }) => {
  const { t } = useTranslation("settings");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useAccountUpdate({ new: WEAK_PASSWORD_CODES });

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setNewPassword("");
      setConfirmPassword("");
      setErrors(NO_ERRORS);
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    const next = { new: validatePassword(newPassword), confirm: validatePasswordConfirmation(newPassword, confirmPassword) };
    setErrors(next);
    if (next.new || next.confirm) return;
    const outcome = await run(() => setPassword(newPassword));
    if (!outcome.done) {
      if (outcome.field) setErrors({ ...NO_ERRORS, [outcome.field]: outcome.message });
      return;
    }
    handleOpenChange(false);
    onSet();
    toast.success(t("setPassword.done"), { description: t("setPassword.doneDescription") });
  };

  return (
    <AccountDialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      title={t("setPassword.title")}
      submitLabel={t("setPassword.submit")}
      formId="set-password-form"
      isPending={isPending}
      onSubmit={handleSubmit}
    >
      <p className="hint">{t("setPassword.text")}</p>
      <PasswordField label={t("changePassword.newPassword")} value={newPassword} onChange={clearingError("new", setNewPassword, setErrors)} error={errors.new} autoComplete="new-password" />
      <PasswordField label={t("changePassword.confirmPassword")} value={confirmPassword} onChange={clearingError("confirm", setConfirmPassword, setErrors)} error={errors.confirm} autoComplete="new-password" />
    </AccountDialog>
  );
};
