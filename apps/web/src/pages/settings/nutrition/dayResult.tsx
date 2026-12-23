import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionGoal } from "@risu/shared/nutrition/profile";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatFactor, formatWhole } from "../../../utils/numberUtils";

interface DayResultProps {
  /** Null while the form is not complete */
  needs: DailyNeeds | null;
  goal: NutritionGoal | null;
  onExplain: () => void;
}

/** "Your day, about 2,390 kcal" worked out live from the form, with how it came about */
export const DayResult: FC<DayResultProps> = ({ needs, goal, onExplain }) => {
  const { t } = useTranslation("settings");
  const way = !needs
    ? t("nutrition.resultEmpty")
    : needs.restingKcal === null
      ? t("nutrition.resultOwn")
      : t(`nutrition.resultWay.${goal ?? "keep"}`, { resting: formatWhole(needs.restingKcal), factor: formatFactor(needs.activityFactor ?? 1) });
  return (
    <div className="nutrition-box" aria-live="polite">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="hint text-sm">{t("nutrition.result")}</span>
        {needs && <span className="nutrition-total">{t("nutrition.resultKcal", { kcal: formatWhole(needs.kcal) })}</span>}
        <span className="hint text-xs">{way}</span>
      </div>
      <Button isIconOnly size="sm" variant="ghost" aria-label={t("nutrition.howWorkedOut")} onPress={onExplain}>
        <Info />
      </Button>
    </div>
  );
};
