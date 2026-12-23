import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { FC } from "react";
import type { NutritionMode } from "../../../utils/nutrition/nutritionForm";
import { Button } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatFactor, formatWhole } from "../../../utils/numberUtils";
import { goalStepKey } from "../../../utils/nutrition/goalSteps";

interface DayResultProps {
  /** Null while the form is not complete */
  needs: DailyNeeds | null;
  mode: NutritionMode;
  goalPercent: number;
  onExplain: () => void;
}

/** "Your day, about 2,390 kcal" worked out live from the form, with how it came about; an own number as it is */
export const DayResult: FC<DayResultProps> = ({ needs, mode, goalPercent, onExplain }) => {
  const { t } = useTranslation("settings");
  const isOwn = needs?.restingKcal === null;
  const way = !needs
    ? t(mode === "own" ? "nutrition.resultEmptyOwn" : "nutrition.resultEmpty")
    : needs.restingKcal === null
      ? t("nutrition.resultOwn")
      : t(`nutrition.resultWay.${goalStepKey(goalPercent)}`, { resting: formatWhole(needs.restingKcal), factor: formatFactor(needs.activityFactor ?? 1) });
  return (
    <div className="nutrition-box" aria-live="polite">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="hint text-sm">{t("nutrition.result")}</span>
        {needs && <span className="nutrition-total">{t(isOwn ? "nutrition.resultOwnKcal" : "nutrition.resultKcal", { kcal: formatWhole(needs.kcal) })}</span>}
        <span className="hint text-xs">{way}</span>
      </div>
      <Button isIconOnly size="sm" variant="ghost" aria-label={t("nutrition.howWorkedOut")} onPress={onExplain}>
        <Info />
      </Button>
    </div>
  );
};
