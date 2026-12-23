import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfileInput } from "@risu/shared/nutrition/profile";
import type { FC, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatFactor, formatNumber, formatWhole } from "../../utils/numberUtils";
import { feetAndInches, poundsOf } from "../../utils/nutrition/bodyUnits";
import { goalStepKey } from "../../utils/nutrition/goalSteps";

const Row: FC<{ label: ReactNode; value: ReactNode; isTotal?: boolean }> = ({ label, value, isTotal }) => (
  <div className={`border-separator flex justify-between gap-3 border-t py-2 text-sm first:border-t-0 ${isTotal ? "font-bold" : ""}`}>
    <span className={isTotal ? undefined : "text-muted"}>{label}</span>
    <span className="font-semibold whitespace-nowrap">{value}</span>
  </div>
);

interface DaySectionProps {
  profile: NutritionProfileInput | null;
  needs: DailyNeeds | null;
  imperial: boolean;
  /** Offers to set the daily needs up when there are none */
  onSetUp?: () => void;
}

/** "Your day" of the explanation: the person's calculation step by step, their own number, or what is used without one */
export const DaySection: FC<DaySectionProps> = ({ profile, needs, imperial, onSetUp }) => {
  const { t } = useTranslation(["recipe", "settings"]);
  const [year] = useState(() => new Date().getFullYear());
  if (!profile || !needs) {
    return (
      <>
        <p className="hint">{t("nutrition.sheet.noProfile")}</p>
        {onSetUp && (
          <Button variant="tertiary" size="sm" className="self-start" onPress={onSetUp}>
            {t("nutrition.sheet.setUp")}
          </Button>
        )}
      </>
    );
  }
  const kcal = (value: number) => t("nutrition.sheet.kcalValue", { kcal: formatWhole(value) });
  const total = <Row label={t("nutrition.sheet.total")} value={t("nutrition.sheet.totalValue", { kcal: formatWhole(needs.kcal) })} isTotal />;

  if (needs.restingKcal === null || !profile.formula || profile.birthYear === null || profile.heightCm === null || profile.weightKg === null || !profile.activity || profile.goalPercent === null) {
    return (
      <Card className="py-1">
        <Row label={t("nutrition.sheet.own")} value={kcal(needs.kcal)} />
        {total}
      </Card>
    );
  }
  const { feet, inches } = feetAndInches(profile.heightCm);
  const height = imperial ? t("settings:nutrition.heightFtIn", { feet, inches }) : t("settings:nutrition.heightCm", { cm: profile.heightCm });
  const weight = imperial ? t("settings:nutrition.weightLb", { lb: poundsOf(profile.weightKg) }) : t("settings:nutrition.weightKg", { kg: formatNumber(profile.weightKg) });
  const age = year - profile.birthYear;
  const goal = goalStepKey(profile.goalPercent);
  return (
    <>
      <Card className="py-1">
        <p className="text-muted py-2 text-sm">
          {t("nutrition.sheet.formulaLine", { formula: t(`nutrition.sheet.formulaName.${profile.formula}`), age, height, weight })}
        </p>
        <Row label={t("nutrition.sheet.resting")} value={kcal(needs.restingKcal)} />
        <Row label={t("nutrition.sheet.activity", { level: t(`settings:nutrition.activities.${profile.activity}`) })} value={t("nutrition.sheet.factor", { factor: formatFactor(needs.activityFactor ?? 1) })} />
        <Row label={t("nutrition.sheet.goal", { goal: t(`settings:nutrition.goalSteps.${goal}`) })} value={t(`nutrition.sheet.goalChange.${goal}`)} />
        {total}
      </Card>
      <p className="hint">{t("nutrition.sheet.formula")}</p>
    </>
  );
};
