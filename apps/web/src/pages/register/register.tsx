import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { AuthNotice } from "../../components/authNotice/authNotice";
import { AuthPage } from "../../components/authPage/authPage";
import { ErrorState } from "../../components/errorState/errorState";
import { LinkExpired } from "../../components/linkExpired/linkExpired";
import { PageLoading } from "../../components/loading/pageLoading";
import { OrDivider } from "../../components/orDivider/orDivider";
import { ProviderButtons } from "../../components/providerButtons/providerButtons";
import { useInstance } from "../../hooks/useInstance";
import { useInvite } from "../../hooks/useInvite";
import { registerMode } from "../../utils/auth/authViews";
import { useSignIn } from "../login/useSignIn";
import { RegisterForm } from "./registerForm/registerForm";
import { RegistrationClosed } from "./registrationClosed/registrationClosed";

/** Create an account: open registration, or with an invite link (`?invite=`); closed otherwise. */
export const Register: FC = () => {
  const { t } = useTranslation("auth");
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("invite");
  const { instance, isLoading } = useInstance();
  const invite = useInvite(inviteToken);
  const signIn = useSignIn(inviteToken ?? undefined);

  if (isLoading) return <PageLoading />;
  if (!instance) return <ErrorState onRetry={() => window.location.reload()} />;

  const mode = registerMode(instance.registration, invite.check);
  if (mode === "loading") return <PageLoading />;
  if (mode === "inviteInvalid") return <LinkExpired kind="invite" />;
  if (mode === "inviteOnly" || mode === "closed") return <RegistrationClosed mode={mode} />;

  const isInvite = mode === "invite";
  const providers = instance.oidcProviders.length > 0 && <ProviderButtons isDisabled={signIn.isLoading} onSelect={signIn.signInWithOidc} />;
  const form = instance.passwordLogin && (
    <RegisterForm inviteToken={inviteToken ?? undefined} lockedEmail={invite.email} signIn={signIn} />
  );

  return (
    <AuthPage
      withLanguage
      title={isInvite ? t(invite.invitedBy ? "register.inviteTitleBy" : "register.inviteTitle", { name: instance.instanceName, inviter: invite.invitedBy }) : t("register.title")}
      text={isInvite ? t("register.inviteText") : t("register.openText")}
      footer={(
        <p>
          <Trans t={t} i18nKey="register.hasAccount" components={{ goto: <Link to="/login" className="text-link" /> }} />
        </p>
      )}
    >
      {signIn.error && <AuthNotice status="danger">{signIn.error}</AuthNotice>}
      {/* The invite page leads with the form (it is for this person); open registration offers the providers first */}
      {isInvite ? form : providers}
      {form && providers && <OrDivider />}
      {isInvite ? providers : form}
    </AuthPage>
  );
};
