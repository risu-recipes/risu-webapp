import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { Meter } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatPercent, formatWhole } from "../../../utils/numberUtils";

interface DayBarProps {
  comparison: NutritionComparison;
  /** The day's energy, for screen readers */
  dayKcal: number;
}

/** The share of the day's energy as a thin accent bar; with the person's own day, a mark where their meal ends (named for screen readers, and in the info sheet) */
export const DayBar: FC<DayBarProps> = ({ comparison, dayKcal }) => {
  const { t } = useTranslation("recipe");
  const { meal, percent } = comparison;
  const label = meal
    ? t(meal.name === null ? "nutrition.barPersonalMain" : "nutrition.barPersonal", { percent: formatPercent(percent), day: formatWhole(dayKcal), name: meal.name, mealPercent: formatPercent(meal.share) })
    : t("nutrition.barReference", { percent: formatPercent(percent) });
  return (
    <Meter aria-label={label} value={Math.min(percent, 100)} size="sm" className="nutrition-meter nutrition-day">
      <Meter.Track>
        <Meter.Fill />
        {meal && <span className="nutrition-day__mark" style={{ left: `${meal.share}%` }} />}
      </Meter.Track>
    </Meter>
  );
};
