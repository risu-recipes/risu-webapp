import type { FC } from "react";
import type { CookedStats } from "./cooked";
import { useTranslation } from "react-i18next";
import { formatCookedDate } from "./cooked";

export const CookedTimes: FC<CookedStats> = ({ count, lastCookedAt }) => {
  const { t } = useTranslation("recipe");
  return <p className="hint">{lastCookedAt ? t("cook.cookedTimes", { count, date: formatCookedDate(lastCookedAt) }) : t("cook.neverCooked")}</p>;
};
