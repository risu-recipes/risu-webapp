import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { Meter } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatPercent, formatWhole } from "../../../utils/numberUtils";

interface DayBarProps {
  comparison: NutritionComparison;
  /** The day's energy, for screen readers */
  dayKcal: number;
  /** Names the mark under the bar ("Dinner for you"), on the opened card */
  withMarkLabel?: boolean;
}

/** The share of the day's energy as a thin accent bar; with the person's own day, a mark where their meal ends */
export const DayBar: FC<DayBarProps> = ({ comparison, dayKcal, withMarkLabel }) => {
  const { t } = useTranslation("recipe");
  const { meal, percent } = comparison;
  const label = meal
    ? t("nutrition.barPersonal", { percent: formatPercent(percent), day: formatWhole(dayKcal), meal: t(`nutrition.mealName.${meal.meal}`), mealPercent: formatPercent(meal.percent) })
    : t("nutrition.barReference", { percent: formatPercent(percent) });
  return (
    <div className="flex flex-col gap-1">
      <Meter aria-label={label} value={Math.min(percent, 100)} size="sm" className="nutrition-meter nutrition-day">
        <Meter.Track>
          <Meter.Fill />
          {meal && <span className="nutrition-day__mark" style={{ left: `${meal.percent}%` }} />}
        </Meter.Track>
      </Meter>
      {withMarkLabel && meal && (
        <div className="relative h-4" aria-hidden>
          <span className="nutrition-day__mark-label" style={{ left: `${meal.percent}%` }}>{t(`nutrition.mealMark.${meal.meal}`)}</span>
        </div>
      )}
    </div>
  );
};
