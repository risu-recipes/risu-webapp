import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../../components/errorState/errorState";
import { SettingCardLoading } from "../../../../components/loading/settingCardLoading";
import { SubPage } from "../../../../components/subPage/subPage";
import { TwoFactorSection } from "../twoFactorSection/twoFactorSection";
import { useLinkedAccounts } from "../useLinkedAccounts";

/** `/settings/account/two-factor`: whether it is on, setting it up, new backup codes and turning it off. */
export const TwoFactor: FC = () => {
  const { t } = useTranslation("settings");
  const { accounts, error, retry, withPassword } = useLinkedAccounts();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("security.twoFactor")} backTo="/settings/account">
      {accounts ? <TwoFactorSection hasPassword={withPassword} /> : <SettingCardLoading />}
    </SubPage>
  );
};
