import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { FC } from "react";
import type { NutritionMode } from "../../../utils/nutrition/nutritionForm";
import { Button } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatWhole } from "../../../utils/numberUtils";

interface DayResultProps {
  /** Null while the form is not complete */
  needs: DailyNeeds | null;
  mode: NutritionMode;
  onExplain: () => void;
}

/** "Your day, about 2,390 kcal" worked out live from the form, or an own number as it is; the ⓘ explains it */
export const DayResult: FC<DayResultProps> = ({ needs, mode, onExplain }) => {
  const { t } = useTranslation("settings");
  return (
    <div className="nutrition-box">
      <div className="flex min-w-0 flex-1 flex-col" aria-live="polite">
        <span className="hint text-sm">{t("nutrition.result")}</span>
        {needs
          ? <span className="nutrition-total">{t(needs.restingKcal === null ? "nutrition.resultOwnKcal" : "nutrition.resultKcal", { kcal: formatWhole(needs.kcal) })}</span>
          : <span className="text-sm">{t(mode === "own" ? "nutrition.resultEmptyOwn" : "nutrition.resultEmpty")}</span>}
      </div>
      <Button isIconOnly variant="ghost" aria-label={t("nutrition.howWorkedOut")} onPress={onExplain}>
        <Info />
      </Button>
    </div>
  );
};
