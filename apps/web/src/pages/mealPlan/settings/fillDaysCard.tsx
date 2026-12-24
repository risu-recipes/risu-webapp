import type { FC, ReactNode } from "react";
import { Card, Label, NumberField, Separator } from "@heroui/react";
import { maxFillDays } from "@risu/shared/mealPlan";
import { useTranslation } from "react-i18next";

interface FillDaysCardProps {
  fillDays: number;
  isDisabled: boolean;
  onChange: (days: number) => void;
  /** More settings of filling, under a divider in the same card */
  children?: ReactNode;
}

/** How many days ahead the rules fill each day, with minus and plus. */
export const FillDaysCard: FC<FillDaysCardProps> = ({ fillDays, isDisabled, onChange, children }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <span className="row-title">{t("settings.fill.label")}</span>
        <NumberField className="w-36" isDisabled={isDisabled} minValue={1} maxValue={maxFillDays} step={1} value={fillDays} onChange={(days) => !Number.isNaN(days) && days !== fillDays && onChange(days)}>
          <Label className="sr-only">{t("settings.fill.label")}</Label>
          <NumberField.Group>
            <NumberField.DecrementButton />
            <NumberField.Input className="text-center font-bold" />
            <NumberField.IncrementButton />
          </NumberField.Group>
        </NumberField>
      </div>
      <p className="hint">{t("settings.fill.hint", { count: fillDays })}</p>
      {children && (
        <>
          <Separator />
          {children}
        </>
      )}
    </Card>
  );
};
