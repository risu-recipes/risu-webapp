import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { maxFillDays } from "@risu/shared/mealPlan";
import { useTranslation } from "react-i18next";

interface FillDaysRowProps {
  fillDays: number;
  isDisabled: boolean;
  onChange: (days: number) => void;
}

/** How many days ahead the rules fill each day, with minus and plus. */
export const FillDaysRow: FC<FillDaysRowProps> = ({ fillDays, isDisabled, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="list-row min-h-14 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="row-title">{t("settings.fill.label")}</p>
        <p className="hint">{t("settings.fill.hint")}</p>
      </div>
      <NumberField className="w-32 shrink-0" isDisabled={isDisabled} minValue={1} maxValue={maxFillDays} step={1} value={fillDays} onChange={(days) => !Number.isNaN(days) && days !== fillDays && onChange(days)}>
        <Label className="sr-only">{t("settings.fill.label")}</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input className="text-center font-bold" />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>
    </div>
  );
};
