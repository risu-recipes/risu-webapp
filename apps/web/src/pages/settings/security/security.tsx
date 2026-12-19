import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listLinkedAccounts } from "../../../api/auth";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useAsync } from "../../../hooks/useAsync";
import { useInstance } from "../../../hooks/useInstance";
import { hasPassword } from "../../../utils/auth/linkedAccounts";
import { useOidcErrorToast } from "../../login/useOidcErrorToast";
import { ChangeEmailModal } from "./changeEmailModal/changeEmailModal";
import { ChangePasswordModal } from "./changePasswordModal/changePasswordModal";
import { EmailVerification } from "./emailVerification/emailVerification";
import { LinkedAccounts } from "./linkedAccounts/linkedAccounts";
import { linkErrorMessage } from "./linkErrorKey";
import { Sessions } from "./sessions/sessions";
import { SetPasswordModal } from "./setPasswordModal/setPasswordModal";
import { TwoFactorSection } from "./twoFactorSection/twoFactorSection";

/** `/settings/security`: email and password, two-factor, linked sign-ins and sessions. */
export const Security: FC = () => {
  const { t } = useTranslation("settings");
  const { user } = useAuth();
  const [version, setVersion] = useState(0);
  const { data: accounts, error, retry } = useAsync(listLinkedAccounts, version);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isSetPasswordOpen, setIsSetPasswordOpen] = useState(false);
  const { instance } = useInstance();
  useOidcErrorToast(linkErrorMessage);

  const reload = () => setVersion((count) => count + 1);

  if (error) return <ErrorState onRetry={retry} />;

  // An account that logs in through a provider only has no password to change
  const withPassword = accounts ? hasPassword(accounts) : false;

  return (
    <SubPage title={t("security.title")} backTo="/settings">
      {!accounts ? (
        <RowsLoading variant="menu" count={2} lead="icon" isSmallText trailing="chevron" />
      ) : (
        <>
          <section className="flex flex-col gap-2">
            <p className="section-label px-1">{t("security.signIn")}</p>
            <Card className="list-card">
              <ListBox aria-label={t("security.signIn")}>
                <SettingsRow id="change-email" title={t("security.changeEmail")} description={user?.email} onPress={() => setIsEmailOpen(true)} />
                {withPassword && <SettingsRow id="change-password" title={t("security.changePassword")} onPress={() => setIsPasswordOpen(true)} />}
                {!withPassword && instance?.passwordLogin && (
                  <SettingsRow id="set-password" title={t("security.setPassword")} description={t("security.setPasswordText")} onPress={() => setIsSetPasswordOpen(true)} />
                )}
              </ListBox>
            </Card>
            {/* Without mail there is no link to send */}
            {user && !user.emailVerified && instance?.emailEnabled && <EmailVerification email={user.email} />}
          </section>

          <section className="flex flex-col gap-2">
            <p className="section-label px-1">{t("security.twoFactor")}</p>
            <TwoFactorSection hasPassword={withPassword} />
          </section>

          <LinkedAccounts accounts={accounts} onChanged={reload} />

          <section className="flex flex-col gap-2">
            <p className="section-label px-1">{t("security.sessions")}</p>
            <Sessions />
          </section>

          <ChangeEmailModal hasPassword={withPassword} isOpen={isEmailOpen} onOpenChange={setIsEmailOpen} />
          <ChangePasswordModal isOpen={isPasswordOpen} onOpenChange={setIsPasswordOpen} />
          <SetPasswordModal isOpen={isSetPasswordOpen} onOpenChange={setIsSetPasswordOpen} onSet={reload} />
        </>
      )}
    </SubPage>
  );
};
