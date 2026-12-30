import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC, PropsWithChildren } from "react";
import { useTranslation } from "react-i18next";

export const EntryText: FC<PropsWithChildren<{ entry: MealPlanEntry }>> = ({ entry, children }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <span className="min-w-0">
      <span className="row-title block truncate">{entry.title}</span>
      {entry.recipeId && !entry.available && <span className="hint block truncate">{t("entry.unavailable")}</span>}
      {entry.note && <span className="hint block truncate">{entry.note}</span>}
      {children}
    </span>
  );
};
