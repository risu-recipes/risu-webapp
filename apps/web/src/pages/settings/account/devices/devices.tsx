import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SubPage } from "../../../../components/subPage/subPage";
import { Sessions } from "../sessions/sessions";

/** `/settings/account/devices`: where the account is logged in, with a log out on each and for all others at once. */
export const Devices: FC = () => {
  const { t } = useTranslation("settings");
  return (
    <SubPage title={t("security.devices")} backTo="/settings/account">
      <Sessions />
    </SubPage>
  );
};
