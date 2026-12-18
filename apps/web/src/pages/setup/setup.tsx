import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { AuthNotice } from "../../components/authNotice/authNotice";
import { AuthPage } from "../../components/authPage/authPage";
import { ErrorState } from "../../components/errorState/errorState";
import { LoadingScreen } from "../../components/loadingScreen/loadingScreen";
import { ProviderButtons } from "../../components/providerButtons/providerButtons";
import { useInstance } from "../../hooks/useInstance";
import { useSignIn } from "../login/useSignIn";
import { SetupForm } from "./setupForm/setupForm";

/** First run: creates the administrator account (or, with password login off, the first provider sign-in becomes it) */
export const Setup: FC = () => {
  const { t } = useTranslation("auth");
  const { instance, isLoading } = useInstance();
  const signIn = useSignIn();

  if (isLoading) return <LoadingScreen />;
  if (!instance) return <ErrorState onRetry={() => window.location.reload()} />;
  // Nothing to set up once an account exists
  if (!instance.needsSetup) return <Navigate to="/" replace />;

  if (!instance.passwordLogin) {
    return (
      <AuthPage withLanguage title={t("setup.title")} text={t("setup.oidcText")}>
        {signIn.error && <AuthNotice status="danger">{signIn.error}</AuthNotice>}
        <ProviderButtons isDisabled={signIn.isLoading} onSelect={signIn.signInWithOidc} />
      </AuthPage>
    );
  }

  return (
    <AuthPage withLanguage title={t("setup.title")} text={t("setup.text")}>
      <SetupForm defaultName={instance.instanceName} />
    </AuthPage>
  );
};
