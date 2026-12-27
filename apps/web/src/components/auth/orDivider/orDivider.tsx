import type { FC } from "react";
import { useTranslation } from "react-i18next";

export const OrDivider: FC = () => {
  const { t } = useTranslation();
  return <div className="or-divider">{t("or")}</div>;
};
