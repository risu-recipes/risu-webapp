import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { AuthNotice } from "../../components/authNotice/authNotice";
import { AuthPage } from "../../components/authPage/authPage";
import { ErrorState } from "../../components/errorState/errorState";
import { PageLoading } from "../../components/loading/pageLoading";
import { OrDivider } from "../../components/orDivider/orDivider";
import { ProviderButtons } from "../../components/providerButtons/providerButtons";
import { useAuth } from "../../contexts/authContext";
import { useInstance } from "../../hooks/useInstance";
import { safeReturnPath } from "../../utils/auth/accessRules";
import { loginView } from "../../utils/auth/authViews";
import { connectRequestIdOf } from "../../utils/integrations/connect";
import { BannedNotice } from "./bannedNotice/bannedNotice";
import { ConnectCancel, ConnectLoginHeader, useConnectingApp } from "./connectingApp";
import { LoginFooter } from "./loginFooter/loginFooter";
import { LoginForm } from "./loginForm/loginForm";
import { useOidcErrorToast } from "./useOidcErrorToast";
import { useSignIn } from "./useSignIn";

/** Log in with a password and/or a provider; also where a banned account is told so. */
export const Login: FC = () => {
  const { t } = useTranslation("auth");
  const [searchParams] = useSearchParams();
  // An invite link (`?invite=`) keeps its token for the register link and for provider sign-ins
  const inviteToken = searchParams.get("invite") ?? undefined;
  const returnTo = safeReturnPath(searchParams.get("returnTo")) ?? undefined;
  const { instance, isLoading } = useInstance();
  const { isBanned: isSessionBanned } = useAuth();
  const signIn = useSignIn(inviteToken, returnTo);
  // Sent here from the consent page of an AI app: say which app waits
  const connectRequestId = connectRequestIdOf(returnTo);
  const connectingApp = useConnectingApp(connectRequestId);
  useOidcErrorToast();

  if (isLoading) return <PageLoading />;
  if (!instance) return <ErrorState onRetry={() => window.location.reload()} />;

  const view = loginView(instance, inviteToken !== undefined);
  const isBanned = isSessionBanned || signIn.isBanned;

  return (
    <AuthPage
      withLanguage
      text={t("login.text")}
      header={connectingApp && <ConnectLoginHeader app={connectingApp} />}
      footer={
        isBanned ? undefined : (
          <>
            <LoginFooter view={view} inviteToken={inviteToken} />
            {connectingApp && connectRequestId && <ConnectCancel app={connectingApp} requestId={connectRequestId} />}
          </>
        )
      }
    >
      {isBanned ? (
        <BannedNotice ban={isSessionBanned ? undefined : signIn.ban} onBack={isSessionBanned ? undefined : signIn.clearError} />
      ) : (
        <>
          {signIn.error && <AuthNotice status="danger">{signIn.error}</AuthNotice>}
          {view.showPasswordForm && <LoginForm signIn={signIn} returnTo={returnTo} view={view} />}
          {view.showPasswordForm && view.showProviders && <OrDivider />}
          {view.showProviders && <ProviderButtons isDisabled={signIn.isLoading} onSelect={signIn.signInWithOidc} />}
        </>
      )}
    </AuthPage>
  );
};
