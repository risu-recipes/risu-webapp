import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxInstanceNameLength } from "@risu/shared/instance";
import { maxDisplayNameLength } from "@risu/shared/user";
import { usernameFromName } from "@risu/shared/username";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveFirstSettings, setupInstance } from "../../../api/instance";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { EmailField } from "../../../components/emailField/emailField";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { PasswordField } from "../../../components/passwordField/passwordField";
import { UsernameField } from "../../../components/usernameField/usernameField";
import { useAuthAction } from "../../../hooks/useAuthAction";
import { useUsernameInput } from "../../../hooks/useUsernameInput";
import { currentLanguage, i18n } from "../../../i18n/i18n";
import { hasErrors, validateMaxLength, validateRegisterForm } from "../../../utils/validation";

interface SetupFormProps {
  /** The name the instance has until the admin changes it */
  defaultName: string;
}

export const SetupForm: FC<SetupFormProps> = ({ defaultName }) => {
  const { t } = useTranslation("auth");
  const [instanceName, setInstanceName] = useState(defaultName);
  const [language, setLanguage] = useState<string>(() => currentLanguage());
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const username = useUsernameInput({ suggestion: usernameFromName(displayName) || usernameFromName(email.split("@")[0] ?? "") });
  const [errors, setErrors] = useState({ instanceName: "", displayName: "", email: "", password: "", confirmPassword: "" });
  const { isPending, error, run } = useAuthAction();

  // The default language is the page's too, so setup needs no second language select
  const chooseLanguage = (next: string) => {
    setLanguage(next);
    void i18n.changeLanguage(next);
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = {
      instanceName: validateMaxLength(instanceName, maxInstanceNameLength),
      displayName: validateMaxLength(displayName, maxDisplayNameLength),
      // A typo here would lock out the only admin, so the password is asked twice like on sign-up
      ...validateRegisterForm(email, password, confirmPassword),
    };
    setErrors(next);
    const usernameOk = username.validate();
    if (hasErrors(next) || !usernameOk) return;
    void run(async () => {
      await setupInstance({ email, password, displayName: displayName.trim() || undefined, username: username.username });
      // The new admin names the instance; a failure here is not worth losing the account over
      await saveFirstSettings({ instanceName: instanceName.trim() || defaultName, defaultLanguage: language }).catch(console.error);
      // The new account is signed in; starting afresh lets every part of the app see the finished setup
      window.location.assign("/");
    }, t("setup.failed"));
  };

  return (
    <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
      {error && <AuthNotice status="danger">{error}</AuthNotice>}
      <TextField fullWidth value={instanceName} onChange={setInstanceName} isInvalid={!!errors.instanceName}>
        <Label>{t("setup.instanceName")}</Label>
        <Input maxLength={maxInstanceNameLength} />
        <FieldError>{errors.instanceName}</FieldError>
      </TextField>
      <LanguageSelect choice={{ value: language, onChange: chooseLanguage, label: t("setup.defaultLanguage") }} />
      <p className="section-label mt-2">{t("setup.firstAdmin")}</p>
      <TextField fullWidth value={displayName} onChange={setDisplayName} isInvalid={!!errors.displayName} autoComplete="name">
        <Label>{t("fields.name")}</Label>
        <Input placeholder={t("fields.namePlaceholder")} />
        <FieldError>{errors.displayName}</FieldError>
      </TextField>
      <UsernameField input={username} />
      <EmailField value={email} onChange={setEmail} error={errors.email} />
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
      <p className="hint flex items-center gap-2">
        <ShieldCheck className="size-4 shrink-0" />
        {t("setup.adminNote")}
      </p>
      <Button variant="primary" type="submit" fullWidth isPending={isPending}>
        {t("setup.submit")}
      </Button>
    </Form>
  );
};
