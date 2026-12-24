import type { PlanToListResult } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { dayLabel } from "@/utils/dates/dayLabels";

/** What adding the range did: the recipes now on the list and the entries left out, with why. */
export const ListResult: FC<{ result: PlanToListResult }> = ({ result }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-4">
      <p className="row-title">{t("list.added", { count: result.added.length })}</p>
      <ul className="flex flex-col gap-1" aria-label={t("list.addedList")}>
        {result.added.map((recipe) => (
          <li key={recipe.recipeId} className="flex justify-between gap-3">
            <span className="truncate">{recipe.title}</span>
            <span className="hint shrink-0">{t("list.ingredientCount", { count: recipe.ingredientCount })}</span>
          </li>
        ))}
      </ul>
      {result.skipped.length > 0 && (
        <>
          <p className="section-label">{t("list.skipped")}</p>
          <ul className="flex flex-col gap-1" aria-label={t("list.skippedList")}>
            {result.skipped.map((entry) => (
              <li key={entry.entryId} className="flex justify-between gap-3">
                <span className="truncate">
                  {entry.title} <span className="hint">({dayLabel(entry.date)})</span>
                </span>
                <span className="hint shrink-0">{t(`list.reason.${entry.reason}`)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};
