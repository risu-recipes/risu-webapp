import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router";
import { AuthNotice } from "../../components/authNotice/authNotice";
import { AuthPage } from "../../components/authPage/authPage";
import { LoadingScreen } from "../../components/loadingScreen/loadingScreen";
import { useInstance } from "../../hooks/useInstance";
import { ForgotPasswordForm } from "./forgotPasswordForm/forgotPasswordForm";
import { ForgotPasswordSent } from "./forgotPasswordSent/forgotPasswordSent";

/** Asks for a reset mail; without email on the instance it points to the admin, who can send a link. */
export const ForgotPassword: FC = () => {
  const { t } = useTranslation("auth");
  const { instance, isLoading } = useInstance();
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (isLoading) return <LoadingScreen />;
  // Without a password there is nothing to reset
  if (instance && !instance.passwordLogin) return <Navigate to="/login" replace />;

  if (sentTo) return <ForgotPasswordSent email={sentTo} />;

  if (instance && !instance.emailEnabled) {
    return (
      <AuthPage title={t("forgotPassword.title")}>
        <AuthNotice title={t("forgotPassword.noEmailTitle")}>{t("forgotPassword.noEmailText")}</AuthNotice>
        <p className="hint text-center">{t("forgotPassword.noEmailLink")}</p>
        <Link to="/login" className={buttonVariants({ variant: "outline", fullWidth: true })}>
          {t("backToLogin")}
        </Link>
      </AuthPage>
    );
  }

  return (
    <AuthPage title={t("forgotPassword.title")} text={t("forgotPassword.text")}>
      <ForgotPasswordForm onSent={setSentTo} />
    </AuthPage>
  );
};
