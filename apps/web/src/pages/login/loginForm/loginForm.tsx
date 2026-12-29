import type { FC, FormEvent } from "react";
import type { useSignIn } from "@/hooks/auth/useSignIn";
import type { LoginView } from "@/utils/auth/authViews";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { signInWithEmail } from "@/api/auth";
import { EmailField } from "@/components/fields/emailField/emailField";
import { PasswordField } from "@/components/fields/passwordField/passwordField";
import { useAuth } from "@/contexts/authContext";
import { twoFactorPath } from "@/utils/auth/accessRules";
import { assertSignedIn } from "@/utils/auth/authErrors";
import { hasErrors, validateLoginForm } from "@/utils/validation";

interface LoginFormProps {
  signIn: ReturnType<typeof useSignIn>;
  returnTo?: string;
  view: LoginView;
  initial?: { email: string; password: string };
}

/** A second step follows with 2FA, else the page moves on when the session is read */
export const LoginForm: FC<LoginFormProps> = ({ signIn, returnTo, view, initial }) => {
  const { t } = useTranslation(["auth", "common"]);
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState(initial?.password ?? "");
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
