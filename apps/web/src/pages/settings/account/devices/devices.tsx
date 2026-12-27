import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { Sessions } from "./sessions";

export const Devices: FC = () => {
  const { t } = useTranslation("settings");
  return (
    <SubPage title={t("security.devices")} backTo="/settings/account">
      <Sessions />
    </SubPage>
  );
};
