import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { useTranslation } from "react-i18next";
import { formatNumber, formatPercent } from "../../../utils/numberUtils";

/** "About 520 kcal" and, when it compares, the share of the day beside it */
export const NutritionTotal: FC<{ kcal: number; comparison: NutritionComparison | null }> = ({ kcal, comparison }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex items-baseline gap-2">
      {/* The calories stay on one line; the share beside them wraps instead ("16 % von 2.000 kcal" in German) */}
      <p className="nutrition-total flex-1 whitespace-nowrap">{t("nutrition.kcal", { value: formatNumber(kcal) })}</p>
      {comparison && (
        <span className={`min-w-0 text-end ${comparison.isPersonal ? "text-sm font-semibold" : "hint text-sm"}`}>
          {t(comparison.isPersonal ? "nutrition.ofYourDay" : "nutrition.ofReferenceDay", { percent: formatPercent(comparison.percent) })}
        </span>
      )}
    </div>
  );
};
