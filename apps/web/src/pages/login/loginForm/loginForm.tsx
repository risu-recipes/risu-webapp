import type { FC, FormEvent } from "react";
import type { LoginView } from "../../../utils/auth/authViews";
import type { useSignIn } from "../useSignIn";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { signInWithEmail } from "../../../api/auth";
import { EmailField } from "../../../components/emailField/emailField";
import { PasswordField } from "../../../components/passwordField/passwordField";
import { useAuth } from "../../../contexts/authContext";
import { twoFactorPath } from "../../../utils/auth/accessRules";
import { hasErrors, validateLoginForm } from "../../../utils/validation";
import { assertSignedIn } from "../authErrorMessage";

interface LoginFormProps {
  signIn: ReturnType<typeof useSignIn>;
  returnTo?: string;
  view: LoginView;
}

/** Email and password; a second step follows for accounts with 2FA, otherwise the page itself moves on when the session is read. */
export const LoginForm: FC<LoginFormProps> = ({ signIn, returnTo, view }) => {
  const { t } = useTranslation(["auth", "common"]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({ email: "", password: "" });
  const { refresh } = useAuth();
  const navigate = useNavigate();

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = validateLoginForm(email, password);
    setErrors(next);
    if (hasErrors(next)) return;
    void signIn.signIn(async () => {
      const { twoFactorRequired } = await signInWithEmail(email, password);
      if (twoFactorRequired) {
        void navigate(twoFactorPath(returnTo));
        return;
      }
      assertSignedIn(await refresh());
    });
  };

  return (
    <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
      <EmailField value={email} onChange={setEmail} error={errors.email} />
      <PasswordField
        label={t("fields.password")}
        placeholder={t("login.passwordPlaceholder")}
        value={password}
        onChange={setPassword}
        error={errors.password}
        autoComplete="current-password"
      />
      {view.showForgotLink && (
        <Link to="/forgot-password" className="text-link self-end text-sm">
          {t("login.forgotPassword")}
        </Link>
      )}
      {view.showAdminResetHint && <p className="hint">{t("login.adminReset")}</p>}
      <Button variant="primary" type="submit" fullWidth isPending={signIn.isLoading}>
        {t("common:actions.logIn")}
      </Button>
    </Form>
  );
};
