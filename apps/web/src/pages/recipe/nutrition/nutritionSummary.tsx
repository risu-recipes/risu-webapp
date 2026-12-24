import type { FC, ReactNode } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { useTranslation } from "react-i18next";
import { suggestionText } from "../../../utils/nutrition/servingsText";
import { DayBar } from "./dayBar";
import { HighlightWords } from "./highlightWords";
import { NutritionTotal } from "./nutritionTotal";

interface NutritionSummaryProps {
  kcal: number;
  comparison: NutritionComparison | null;
  dayKcal: number;
  /** Beside the calories: the info button of the opened card */
  info?: ReactNode;
}

/** The top of the card, the same closed and open: the calories, the share of the day, the suggested amount and the highlights */
export const NutritionSummary: FC<NutritionSummaryProps> = ({ kcal, comparison, dayKcal, info }) => {
  const { t } = useTranslation("recipe");
  const suggestion = comparison?.suggestion;
  return (
    <div className="flex flex-col gap-2.5">
      <NutritionTotal kcal={kcal} comparison={comparison} info={info} />
      {comparison && <DayBar comparison={comparison} dayKcal={dayKcal} />}
      {suggestion && (
        <p className="text-sm font-semibold wrap-anywhere">{suggestionText(t, suggestion)}</p>
      )}
      {comparison && comparison.highlights.length > 0 && <HighlightWords highlights={comparison.highlights} />}
    </div>
  );
};
