import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** The title of a planned meal, with its note and whether its recipe is gone in lines below. */
export const EntryText: FC<{ entry: MealPlanEntry }> = ({ entry }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <span className="min-w-0">
      <span className="row-title block truncate">{entry.title}</span>
      {entry.recipeId && !entry.available && <span className="hint block truncate">{t("entry.unavailable")}</span>}
      {entry.note && <span className="hint block truncate">{entry.note}</span>}
    </span>
  );
};
