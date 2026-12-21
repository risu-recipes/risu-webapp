import type { FC, FormEvent } from "react";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changePassword } from "../../../../api/auth";
import { setPassword } from "../../../../api/me";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { hasErrors, validatePasswordChange } from "../../../../utils/validation";
import { AccountDialog } from "../accountDialog/accountDialog";
import { clearingError, useAccountUpdate, WEAK_PASSWORD_CODES, WRONG_PASSWORD_CODES } from "../accountDialog/useAccountUpdate";

interface PasswordModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Whether the current password is asked: it changes the password of an account that has one. Without it the
   * modal adds a password to an account that signs in through a provider only (the server asks for a recent sign-in).
   */
  askCurrent: boolean;
  /** After the password was added, so the page shows "change password" from now on */
  onSet?: () => void;
}

const NO_ERRORS = { current: "", new: "", confirm: "" };

/** Changes the password, or adds one to an account that has none. */
export const PasswordModal: FC<PasswordModalProps> = ({ isOpen, onOpenChange, askCurrent, onSet }) => {
  const { t } = useTranslation("settings");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useAccountUpdate(askCurrent ? { current: WRONG_PASSWORD_CODES, new: WEAK_PASSWORD_CODES } : { new: WEAK_PASSWORD_CODES });
  const keys = askCurrent ? "changePassword" : "setPassword";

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
    const next = { ...validatePasswordChange(currentPassword, newPassword, confirmPassword), ...(askCurrent ? {} : { current: "" }) };
    setErrors(next);
    if (hasErrors(next)) return;

    const outcome = await run(() => (askCurrent ? changePassword(currentPassword, newPassword) : setPassword(newPassword)));
    if (!outcome.done) {
      if (outcome.field) setErrors({ ...NO_ERRORS, [outcome.field]: outcome.message });
      return;
    }
    handleOpenChange(false);
    onSet?.();
    toast.success(t(askCurrent ? "changePassword.updated" : "setPassword.done"), {
      description: t(askCurrent ? "changePassword.updatedDescription" : "setPassword.doneDescription"),
    });
  };

  return (
    <AccountDialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      title={t(`${keys}.title`)}
      submitLabel={t(`${keys}.submit`)}
      formId={askCurrent ? "change-password-form" : "set-password-form"}
      isPending={isPending}
      onSubmit={handleSubmit}
    >
      {!askCurrent && <p className="hint">{t("setPassword.text")}</p>}
      {askCurrent && (
        <PasswordField
          label={t("accountDialog.currentPassword")}
          value={currentPassword}
          onChange={clearingError("current", setCurrentPassword, setErrors)}
          error={errors.current}
          autoComplete="current-password"
        />
      )}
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
