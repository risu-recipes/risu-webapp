import type { FC } from "react";
import { Description, Label, NumberField } from "@heroui/react";
import { mealShareRange } from "@risu/shared/category";
import { useTranslation } from "react-i18next";

/** Whole percent only, so neither "." nor "," has to be read */
const WHOLE_NUMBER: Intl.NumberFormatOptions = { useGrouping: false, maximumFractionDigits: 0 };

interface MealShareFieldProps {
  /** Null shows an empty field */
  value: number | null;
  onChange: (value: number | null) => void;
}

/** "Share of the day" in whole percent from 1 to 100; emptying the field gives null */
export const MealShareField: FC<MealShareFieldProps> = ({ value, onChange }) => {
  const { t } = useTranslation("categories");
  return (
    <NumberField
      fullWidth
      formatOptions={WHOLE_NUMBER}
      minValue={mealShareRange.min}
      maxValue={mealShareRange.max}
      value={value ?? Number.NaN}
      onChange={(next) => onChange(Number.isNaN(next) ? null : next)}
    >
      <Label>{t("dialog.mealShare")}</Label>
      <NumberField.Group className="grid-cols-[minmax(0,1fr)_auto]">
        <NumberField.Input className="min-w-0" />
        <span className="hint shrink-0 pe-3" aria-hidden>%</span>
      </NumberField.Group>
      <Description>{t("dialog.mealShareHint")}</Description>
    </NumberField>
  );
};
