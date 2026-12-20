import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router";
import { AuthPage } from "../../components/authPage/authPage";
import { PageLoading } from "../../components/loading/pageLoading";
import { Notice } from "../../components/notice/notice";
import { useInstance } from "../../hooks/useInstance";
import { ForgotPasswordForm } from "./forgotPasswordForm/forgotPasswordForm";
import { ForgotPasswordSent } from "./forgotPasswordSent/forgotPasswordSent";

/** Asks for a reset mail; without email on the instance it points to the admin, who can send a link. */
export const ForgotPassword: FC = () => {
  const { t } = useTranslation("auth");
  const { instance, isLoading } = useInstance();
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (isLoading) return <PageLoading />;
  // Without a password there is nothing to reset
  if (instance && !instance.passwordLogin) return <Navigate to="/login" replace />;

  if (sentTo) return <ForgotPasswordSent email={sentTo} />;

  if (instance && !instance.emailEnabled) {
    return (
      <AuthPage title={t("forgotPassword.title")}>
        <Notice title={t("forgotPassword.noEmailTitle")}>{t("forgotPassword.noEmailText")}</Notice>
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
