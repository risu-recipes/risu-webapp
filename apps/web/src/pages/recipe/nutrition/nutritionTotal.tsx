import type { FC, ReactNode } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { useTranslation } from "react-i18next";
import { formatNumber, formatPercent } from "../../../utils/numberUtils";

interface NutritionTotalProps {
  kcal: number;
  comparison: NutritionComparison | null;
  /** Right after the calories */
  info?: ReactNode;
}

/** "About 520 kcal" and, when it compares, the share of the day at the end of the line */
export const NutritionTotal: FC<NutritionTotalProps> = ({ kcal, comparison, info }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex items-center gap-3">
      {/* The calories stay on one line; the share beside them wraps instead ("16 % von 2.000 kcal" in German) */}
      <p className="nutrition-total whitespace-nowrap">{t("nutrition.kcal", { value: formatNumber(kcal) })}</p>
      {info}
      {comparison && (
        <span className={`ms-auto min-w-0 text-end ${comparison.isPersonal ? "text-sm font-semibold" : "hint text-sm"}`}>
          {t(comparison.isPersonal ? "nutrition.ofYourDay" : "nutrition.ofReferenceDay", { percent: formatPercent(comparison.percent) })}
        </span>
      )}
    </div>
  );
};
