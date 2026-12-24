import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { listSessions } from "@/api/auth";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { useOidcErrorToast } from "@/hooks/auth/useOidcErrorToast";
import { useAsync } from "@/hooks/useAsync";
import { useInstance } from "@/hooks/useInstance";
import { ChangeEmailModal } from "./changeEmailModal/changeEmailModal";
import { DeleteAccountDialog } from "./deleteAccount/deleteAccountDialog";
import { EmailVerification } from "./emailVerification/emailVerification";
import { providerRows } from "./linkedSignIns/linkedProviders";
import { PasswordModal } from "./passwordModal/passwordModal";
import { useLinkedAccounts } from "./useLinkedAccounts";
import { verificationErrorMessage } from "./verificationErrorMessage";

type Sheet = "email" | "password" | "setPassword" | "delete";

/**
 * `/settings/account`: one row each for email, password, two-factor, linked sign-ins and devices, which open their sheet
 * or page; deleting the account is the red row at the end.
 */
export const Account: FC = () => {
  const { t } = useTranslation("settings");
  const { user } = useAuth();
  const { instance } = useInstance();
  const { accounts, error, retry, withPassword, reload } = useLinkedAccounts();
  const loadSessions = useCallback(() => listSessions(), []);
  const { data: sessions } = useAsync(loadSessions);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // The link that verifies the email address comes back here, with an error when it did not work
  useOidcErrorToast(verificationErrorMessage);

  if (error) return <ErrorState onRetry={retry} />;

  const sheetProps = (name: Sheet) => ({ isOpen: sheet === name, onOpenChange: (isOpen: boolean) => setSheet(isOpen ? name : null) });
  const providers = accounts ? providerRows(accounts, instance?.oidcProviders ?? []) : [];
  const linkedCount = providers.filter((row) => row.account !== null).length;
  // A confirmed address changes only after a mail to it, so not on a server without mail
  const canChangeEmail = !user?.emailVerified || instance === null || instance.emailEnabled;
  const value = (text: string | number | undefined) => text !== undefined && <span className="row-value">{text}</span>;

  return (
    <SubPage title={t("account.title")} backTo="/settings">
      {!accounts ? (
        <RowsLoading variant="menu" count={5} lines={0} trailing="chevron" />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Card className="list-card">
              <ListBox aria-label={t("account.title")}>
                <SettingsRow
                  id="email"
                  title={t("security.email")}
                  end={value(user?.email)}
                  description={canChangeEmail ? undefined : t("changeEmail.notPossible")}
                  isDisabled={!canChangeEmail}
                  onPress={() => setSheet("email")}
                />
                {withPassword && <SettingsRow id="password" title={t("security.password")} onPress={() => setSheet("password")} />}
                {!withPassword && instance?.passwordLogin && <SettingsRow id="set-password" title={t("security.setPassword")} onPress={() => setSheet("setPassword")} />}
                <SettingsRow id="two-factor" title={t("security.twoFactor")} end={value(user?.twoFactorEnabled ? t("security.on") : t("security.off"))} href="/settings/account/two-factor" />
                {providers.length > 0 && <SettingsRow id="linked" title={t("security.linked")} end={value(linkedCount)} href="/settings/account/linked" />}
                <SettingsRow id="devices" title={t("security.devices")} end={value(sessions?.sessions.length)} href="/settings/account/devices" />
              </ListBox>
            </Card>
            {/* Without mail there is no link to send */}
            {user && !user.emailVerified && instance?.emailEnabled && <EmailVerification email={user.email} />}
          </div>

          <Card className="list-card">
            <ListBox aria-label={t("account.deleteButton")}>
              <SettingsRow id="delete" variant="danger" title={t("account.deleteButton")} onPress={() => setSheet("delete")} />
            </ListBox>
          </Card>

          <ChangeEmailModal hasPassword={withPassword} {...sheetProps("email")} />
          <PasswordModal askCurrent {...sheetProps("password")} />
          <PasswordModal askCurrent={false} {...sheetProps("setPassword")} onSet={reload} />
          <DeleteAccountDialog hasPassword={withPassword} {...sheetProps("delete")} />
        </>
      )}
    </SubPage>
  );
};
