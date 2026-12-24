import type { FC, FormEvent } from "react";
import { Button, Form, toast } from "@heroui/react";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { resetPassword } from "@/api/auth";
import { AuthPage } from "@/components/auth/authPage/authPage";
import { NewPasswordFields } from "@/components/fields/newPasswordFields/newPasswordFields";
import { LinkExpired } from "@/components/states/linkExpired/linkExpired";
import { Notice } from "@/components/states/notice/notice";
import { useAuth } from "@/contexts/authContext";
import { useAuthAction } from "@/hooks/auth/useAuthAction";
import { isLinkExpiredError } from "@/utils/auth/authErrors";
import { hasErrors, validateResetForm } from "@/utils/validation";

/** `/reset-password/:token`: a new password from a link the mail (or the admin) gave. */
export const ResetPassword: FC = () => {
  const { t } = useTranslation("auth");
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { userLoggedIn, refresh } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({ password: "", confirmPassword: "" });
  const { isPending, error, failure, run } = useAuthAction();

  // The token can only be judged by the server, when the password is sent
  if (isLinkExpiredError(failure)) return <LinkExpired kind="reset" />;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = validateResetForm(password, confirmPassword);
    setErrors(next);
    if (hasErrors(next)) return;
    if (await run(() => resetPassword(token, password))) {
      toast.success(t("resetPassword.done"));
      // The reset ends every session of that account, possibly the one open here
      if (userLoggedIn) await refresh();
      void navigate("/login", { replace: true });
    }
  };

  return (
    <AuthPage title={t("resetPassword.title")}>
      <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
        {error && <Notice status="danger">{error}</Notice>}
        <NewPasswordFields
          isReset
          password={password}
          onPasswordChange={setPassword}
          confirmPassword={confirmPassword}
          onConfirmPasswordChange={setConfirmPassword}
          errors={errors}
        />
        <Button variant="primary" type="submit" fullWidth isPending={isPending}>
          {t("resetPassword.submit")}
        </Button>
        <p className="hint flex items-center gap-2">
          <ShieldCheck className="size-4 shrink-0" />
          {t("resetPassword.logsOut")}
        </p>
      </Form>
    </AuthPage>
  );
};
