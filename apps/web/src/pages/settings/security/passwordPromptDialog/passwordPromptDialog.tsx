import type { FC, FormEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { i18n } from "../../../../i18n/i18n";
import { AccountDialog } from "../accountDialog/accountDialog";
import { useAccountUpdate, WRONG_PASSWORD_CODES } from "../accountDialog/useAccountUpdate";

interface PasswordPromptDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  text: string;
  submitLabel: string;
  formId: string;
  /** Does what the password confirms; a thrown error is shown at the field */
  onConfirm: (password: string) => Promise<void>;
}

/** Asks for the current password before something sensitive (turning off 2FA, new backup codes). */
export const PasswordPromptDialog: FC<PasswordPromptDialogProps> = ({ isOpen, onOpenChange, title, text, submitLabel, formId, onConfirm }) => {
  const { t } = useTranslation("settings");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { isPending, run } = useAccountUpdate({ password: WRONG_PASSWORD_CODES });

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setPassword("");
      setError("");
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    if (!password) {
      setError(i18n.t("common:validation.currentPasswordRequired"));
      return;
    }
    const outcome = await run(() => onConfirm(password));
    if (!outcome.done) {
      if (outcome.field) setError(outcome.message);
      return;
    }
    handleOpenChange(false);
  };

  return (
    <AccountDialog isOpen={isOpen} onOpenChange={handleOpenChange} title={title} submitLabel={submitLabel} formId={formId} isPending={isPending} onSubmit={handleSubmit}>
      <p className="hint">{text}</p>
      <PasswordField
        label={t("accountDialog.currentPassword")}
        value={password}
        onChange={(value) => {
          setPassword(value);
          setError("");
        }}
        error={error}
        autoComplete="current-password"
      />
    </AccountDialog>
  );
};
