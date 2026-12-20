import type { FC, FormEvent } from "react";
import type { useSignIn } from "../../login/useSignIn";
import { Button, Form } from "@heroui/react";
import { usernameFromName } from "@risu/shared/username";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { signUpWithEmail } from "../../../api/auth";
import { DisplayNameField } from "../../../components/displayNameField/displayNameField";
import { EmailField } from "../../../components/emailField/emailField";
import { PasswordField } from "../../../components/passwordField/passwordField";
import { UsernameField } from "../../../components/usernameField/usernameField";
import { useAuth } from "../../../contexts/authContext";
import { useUsernameInput } from "../../../hooks/useUsernameInput";
import { hasErrors, validateSignUpForm } from "../../../utils/validation";
import { assertSignedIn } from "../../login/authErrors";

interface RegisterFormProps {
  /** From the invite link; sent with the sign-up */
  inviteToken?: string;
  /** An invite made for one address fixes it */
  lockedEmail?: string | null;
  signIn: ReturnType<typeof useSignIn>;
}

export const RegisterForm: FC<RegisterFormProps> = ({ inviteToken, lockedEmail, signIn }) => {
  const { t } = useTranslation("auth");
  const [displayName, setDisplayName] = useState("");
  const username = useUsernameInput({ suggestion: usernameFromName(displayName) });
  const [email, setEmail] = useState(lockedEmail ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({ displayName: "", email: "", password: "", confirmPassword: "" });
  const { refresh } = useAuth();

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = validateSignUpForm(displayName, email, password, confirmPassword);
    setErrors(next);
    const usernameOk = username.validate();
    if (hasErrors(next) || !usernameOk) return;
    void signIn.signIn(async () => {
      await signUpWithEmail({ name: displayName.trim(), username: username.username, email, password }, inviteToken);
      assertSignedIn(await refresh());
    });
  };

  return (
    <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
      <DisplayNameField value={displayName} onChange={setDisplayName} error={errors.displayName} />
      <UsernameField input={username} />
      <EmailField
        value={email}
        onChange={setEmail}
        error={errors.email}
        isReadOnly={!!lockedEmail}
        description={lockedEmail ? t("register.emailLocked") : undefined}
      />
      <PasswordField
        label={t("fields.password")}
        value={password}
        onChange={setPassword}
        error={errors.password}
        autoComplete="new-password"
        description={t("fields.passwordHint")}
      />
      <PasswordField
        label={t("fields.confirmPassword")}
        placeholder={t("fields.confirmPasswordPlaceholder")}
        value={confirmPassword}
        onChange={setConfirmPassword}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />
      <Button variant="primary" type="submit" fullWidth isPending={signIn.isLoading}>
        {t("registerForm.submit")}
      </Button>
    </Form>
  );
};
