import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfileInput } from "@risu/shared/nutrition/profile";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatFactor, formatNumber, formatWhole } from "../../utils/numberUtils";
import { feetAndInches, poundsOf } from "../../utils/nutrition/bodyUnits";
import { goalStepKey } from "../../utils/nutrition/goalSteps";
import { NutritionRow } from "./nutritionRow";

interface DaySectionProps {
  profile: NutritionProfileInput | null;
  needs: DailyNeeds | null;
  imperial: boolean;
  /** Opens the daily needs, to set them up or change them; left out where that is not possible */
  onEdit?: () => void;
}

/** "Your day" of the explanation: the person's calculation step by step, their own number, or what is used without one */
export const DaySection: FC<DaySectionProps> = ({ profile, needs, imperial, onEdit }) => {
  const { t } = useTranslation(["recipe", "settings"]);
  const [year] = useState(() => new Date().getFullYear());
  const editButton = onEdit && (
    <Button variant="tertiary" size="sm" className="self-start" onPress={onEdit}>
      {t(profile ? "nutrition.editNeeds" : "nutrition.sheet.setUp")}
    </Button>
  );
  if (!profile || !needs) {
    return (
      <>
        <p className="hint">{t("nutrition.sheet.noProfile")}</p>
        {editButton}
      </>
    );
  }
  const total = { value: t(needs.restingKcal === null ? "nutrition.sheet.kcalValue" : "nutrition.sheet.totalValue", { kcal: formatWhole(needs.kcal) }), isTotal: true };

  if (needs.restingKcal === null || !profile.formula || profile.birthYear === null || profile.heightCm === null || profile.weightKg === null || !profile.activity || profile.goalPercent === null) {
    return (
      <>
        <ul className="nutrition-rows" aria-label={t("nutrition.sheet.day")}>
          <NutritionRow label={t("nutrition.sheet.own")} {...total} />
        </ul>
        {editButton}
      </>
    );
  }
  const { feet, inches } = feetAndInches(profile.heightCm);
  const height = imperial ? t("settings:nutrition.heightFtIn", { feet, inches }) : t("settings:nutrition.heightCm", { cm: profile.heightCm });
  const weight = imperial ? t("settings:nutrition.weightLb", { lb: poundsOf(profile.weightKg) }) : t("settings:nutrition.weightKg", { kg: formatNumber(profile.weightKg) });
  const goal = goalStepKey(profile.goalPercent);
  return (
    <>
      <ul className="nutrition-rows" aria-label={t("nutrition.sheet.day")}>
        <NutritionRow
          label={t("nutrition.sheet.resting")}
          detail={t("nutrition.sheet.formulaLine", { formula: t(`nutrition.sheet.formulaName.${profile.formula}`), age: year - profile.birthYear, height, weight })}
          value={t("nutrition.sheet.kcalValue", { kcal: formatWhole(needs.restingKcal) })}
        />
        <NutritionRow label={t("nutrition.sheet.activity")} detail={t(`settings:nutrition.activities.${profile.activity}`)} value={t("nutrition.sheet.factor", { factor: formatFactor(needs.activityFactor ?? 1) })} />
        <NutritionRow label={t("nutrition.sheet.goal")} detail={t(`settings:nutrition.goalSteps.${goal}`)} value={t(`nutrition.sheet.goalChange.${goal}`)} />
        <NutritionRow label={t("nutrition.sheet.day")} {...total} />
      </ul>
      {editButton}
    </>
  );
};
