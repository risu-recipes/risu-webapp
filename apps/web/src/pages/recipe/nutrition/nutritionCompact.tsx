import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { useTranslation } from "react-i18next";
import { suggestionText } from "../../../utils/nutrition/servingsText";
import { DayBar } from "./dayBar";
import { HighlightWords } from "./highlightWords";
import { NutritionTotal } from "./nutritionTotal";

interface NutritionCompactProps {
  kcal: number;
  comparison: NutritionComparison | null;
  dayKcal: number;
}

/** The closed card: the calories, the share of the day, the serving suggestion and the highlights */
export const NutritionCompact: FC<NutritionCompactProps> = ({ kcal, comparison, dayKcal }) => {
  const { t } = useTranslation("recipe");
  const suggestion = comparison?.suggestion;
  return (
    <div className="flex flex-col gap-2.5">
      <NutritionTotal kcal={kcal} comparison={comparison} />
      {comparison && <DayBar comparison={comparison} dayKcal={dayKcal} />}
      {suggestion && (
        <p className="text-sm font-semibold wrap-anywhere">{suggestionText(t, suggestion)}</p>
      )}
      {comparison && comparison.highlights.length > 0 && <HighlightWords highlights={comparison.highlights} />}
    </div>
  );
};
