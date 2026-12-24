import type { FC, FormEvent } from "react";
import { Button, Form, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../../components/asyncButton/asyncButton";
import { PasswordField } from "../../../../components/passwordField/passwordField";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { useAuth } from "../../../../contexts/authContext";
import { i18n } from "../../../../i18n/i18n";
import { matchesUsername } from "../../../../utils/auth/confirmUsername";
import { useDeleteAccount } from "./useDeleteAccount";

interface DeleteAccountDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** The account has a password to ask for; otherwise a recent login proves it is the owner */
  hasPassword: boolean;
}

/**
 * Confirms deleting the own account: typing the username guards against a slip, and the server still asks for proof
 * that it is the owner (the password, or for provider-only accounts a fresh login).
 */
export const DeleteAccountDialog: FC<DeleteAccountDialogProps> = ({ isOpen, onOpenChange, hasPassword }) => {
  const { t } = useTranslation(["settings", "common"]);
  const { user } = useAuth();
  const { isPending, failure, submit, logInAgain, reset } = useDeleteAccount();
  const username = user?.username ?? "";
  const [typedUsername, setTypedUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const needsLogin = failure === "reauth";
  const isConfirmed = matchesUsername(typedUsername, username);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setTypedUsername("");
      setPassword("");
      setPasswordError("");
      reset();
    }
    onOpenChange(open);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isConfirmed) return;
    if (hasPassword && !password) {
      setPasswordError(i18n.t("common:validation.currentPasswordRequired"));
      return;
    }
    setPasswordError("");
    void submit(hasPassword ? password : undefined);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={handleOpenChange} title={t("deleteAccount.title")}>
      <ResponsiveDialog.Body>
        <Form id="delete-account-form" className="flex flex-col gap-3" validationBehavior="aria" onSubmit={handleSubmit}>
          <p>{needsLogin ? t("deleteAccount.reauthText") : t("deleteAccount.text")}</p>
          {!needsLogin && (
            <TextField fullWidth value={typedUsername} onChange={setTypedUsername} autoComplete="off">
              <Label>{t("deleteAccount.typeUsername", { username })}</Label>
              <Input autoCapitalize="none" spellCheck={false} />
            </TextField>
          )}
          {hasPassword && !needsLogin && (
            <PasswordField
              label={t("accountDialog.currentPassword")}
              description={t("deleteAccount.passwordHint")}
              value={password}
              onChange={setPassword}
              error={passwordError || (failure === "wrongPassword" ? i18n.t("auth:errors.wrongPassword") : "")}
              autoComplete="current-password"
            />
          )}
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => handleOpenChange(false)} />
        {needsLogin ? (
          <AsyncButton variant="primary" onPress={logInAgain}>
            {t("deleteAccount.reauthSubmit")}
          </AsyncButton>
        ) : (
          <Button type="submit" form="delete-account-form" variant="danger" isPending={isPending} isDisabled={!isConfirmed}>
            {t("deleteAccount.submit")}
          </Button>
        )}
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
