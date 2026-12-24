import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { AuthPage } from "@/components/auth/authPage/authPage";
import { ProviderButtons } from "@/components/auth/providerButtons/providerButtons";
import { PageLoading } from "@/components/loading/pageLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { Notice } from "@/components/states/notice/notice";
import { useSignIn } from "@/hooks/auth/useSignIn";
import { useInstance } from "@/hooks/useInstance";
import { SetupForm } from "./setupForm/setupForm";

/** First run: creates the administrator account (or, with password login off, the first provider sign-in becomes it) */
export const Setup: FC = () => {
  const { t } = useTranslation("auth");
  const { instance, isLoading } = useInstance();
  const signIn = useSignIn();

  if (isLoading) return <PageLoading />;
  if (!instance) return <ErrorState onRetry={() => window.location.reload()} />;
  // Nothing to set up once an account exists
  if (!instance.needsSetup) return <Navigate to="/" replace />;

  if (!instance.passwordLogin) {
    return (
      <AuthPage withLanguage title={t("setup.title")} text={t("setup.oidcText")}>
        {signIn.error && <Notice status="danger">{signIn.error}</Notice>}
        <ProviderButtons isDisabled={signIn.isLoading} onSelect={signIn.signInWithOidc} />
      </AuthPage>
    );
  }

  return (
    <AuthPage title={t("setup.title")} text={t("setup.text")}>
      <SetupForm defaultName={instance.instanceName} />
    </AuthPage>
  );
};
