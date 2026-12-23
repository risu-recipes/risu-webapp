import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { Meter } from "@heroui/react";
import { Trans, useTranslation } from "react-i18next";
import { formatPercent, formatWhole } from "../../../utils/numberUtils";

interface DayBarProps {
  comparison: NutritionComparison;
  /** The day's energy, for screen readers */
  dayKcal: number;
  /** Names the mark under the bar ("Breakfast · 25%"), on the opened card */
  withMarkLabel?: boolean;
}

/** The share of the day's energy as a thin accent bar; with the person's own day, a mark where their meal ends */
export const DayBar: FC<DayBarProps> = ({ comparison, dayKcal, withMarkLabel }) => {
  const { t } = useTranslation("recipe");
  const { meal, percent } = comparison;
  const label = meal
    ? t(meal.name === null ? "nutrition.barPersonalMain" : "nutrition.barPersonal", { percent: formatPercent(percent), day: formatWhole(dayKcal), name: meal.name, mealPercent: formatPercent(meal.share) })
    : t("nutrition.barReference", { percent: formatPercent(percent) });
  return (
    <div className="flex flex-col gap-1">
      <Meter aria-label={label} value={Math.min(percent, 100)} size="sm" className="nutrition-meter nutrition-day">
        <Meter.Track>
          <Meter.Fill />
          {meal && <span className="nutrition-day__mark" style={{ left: `${meal.share}%` }} />}
        </Meter.Track>
      </Meter>
      {withMarkLabel && meal && (
        <div className="relative h-4" aria-hidden>
          <span className="nutrition-day__mark-label" style={{ left: `${meal.share}%`, transform: `translateX(-${meal.share}%)` }}>
            {meal.name === null
              ? t("nutrition.mealMarkMain", { percent: formatPercent(meal.share) })
              : <Trans t={t} i18nKey="nutrition.mealMark" values={{ percent: formatPercent(meal.share) }} components={{ name: <bdi>{meal.name}</bdi> }} />}
          </span>
        </div>
      )}
    </div>
  );
};
