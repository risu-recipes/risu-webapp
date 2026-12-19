import type { FC, FormEvent } from "react";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changePassword } from "../../../../api/auth";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { hasErrors, validatePasswordChange } from "../../../../utils/validation";
import { AccountDialog } from "../accountDialog/accountDialog";
import { clearingError, useAccountUpdate, WEAK_PASSWORD_CODES, WRONG_PASSWORD_CODES } from "../accountDialog/useAccountUpdate";

interface ChangePasswordModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_ERRORS = { current: "", new: "", confirm: "" };

export const ChangePasswordModal: FC<ChangePasswordModalProps> = ({
  isOpen,
  onOpenChange,
}) => {
  const { t } = useTranslation("settings");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useAccountUpdate({ current: WRONG_PASSWORD_CODES, new: WEAK_PASSWORD_CODES });

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors(NO_ERRORS);
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    const next = validatePasswordChange(currentPassword, newPassword, confirmPassword);
    setErrors(next);
    if (hasErrors(next)) return;

    const outcome = await run(() => changePassword(currentPassword, newPassword));
    if (!outcome.done) {
      if (outcome.field) setErrors({ ...NO_ERRORS, [outcome.field]: outcome.message });
      return;
    }
    handleOpenChange(false);
    toast.success(t("changePassword.updated"), {
      description: t("changePassword.updatedDescription"),
    });
  };

  return (
    <AccountDialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      title={t("changePassword.title")}
      submitLabel={t("changePassword.submit")}
      formId="change-password-form"
      isPending={isPending}
      onSubmit={handleSubmit}
    >
      <PasswordField
        label={t("accountDialog.currentPassword")}
        value={currentPassword}
        onChange={clearingError("current", setCurrentPassword, setErrors)}
        error={errors.current}
        autoComplete="current-password"
      />
      <PasswordField
        label={t("changePassword.newPassword")}
        value={newPassword}
        onChange={clearingError("new", setNewPassword, setErrors)}
        error={errors.new}
        autoComplete="new-password"
      />
      <PasswordField
        label={t("changePassword.confirmPassword")}
        value={confirmPassword}
        onChange={clearingError("confirm", setConfirmPassword, setErrors)}
        error={errors.confirm}
        autoComplete="new-password"
      />
    </AccountDialog>
  );
};
