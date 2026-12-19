import type { FC, FormEvent } from "react";
import { Button, buttonVariants, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { requestPasswordReset } from "../../../api/auth";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { EmailField } from "../../../components/emailField/emailField";
import { useAuthAction } from "../../../hooks/useAuthAction";
import { validateEmail } from "../../../utils/validation";

interface ForgotPasswordFormProps {
  onSent: (email: string) => void;
}

export const ForgotPasswordForm: FC<ForgotPasswordFormProps> = ({ onSent }) => {
  const { t } = useTranslation("auth");
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const { isPending, error, run } = useAuthAction({ keepPending: false });

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const message = validateEmail(email);
    setFieldError(message);
    if (message) return;
    // The server answers the same for known and unknown addresses, so the next page does not reveal which it was
    if (await run(() => requestPasswordReset(email), t("forgotPassword.failed"))) onSent(email);
  };

  return (
    <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
      {error && <AuthNotice status="danger">{error}</AuthNotice>}
      <EmailField value={email} onChange={setEmail} error={fieldError} />
      <Button variant="primary" type="submit" fullWidth isPending={isPending}>
        {t("forgotPassword.submit")}
      </Button>
      <Link to="/login" className={buttonVariants({ variant: "ghost", fullWidth: true })}>
        {t("backToLogin")}
      </Link>
    </Form>
  );
};
