import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { OptionalFilter } from "./optionalFilter";

interface DaysFilterProps {
  label: string;
  /** Null while the filter is off */
  value: number | null;
  /** What it starts at when switched on */
  initial: number;
  onChange: (days: number | null) => void;
}

/** A filter with a number of days, such as "no repeats within 14 days". */
export const DaysFilter: FC<DaysFilterProps> = ({ label, value, initial, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <OptionalFilter label={label} isOn={value !== null} onChange={(isOn) => onChange(isOn ? initial : null)}>
      <div className="flex items-center gap-3">
        <NumberField className="w-32" minValue={1} maxValue={365} step={1} value={value ?? initial} onChange={(days) => !Number.isNaN(days) && onChange(days)}>
          <Label className="sr-only">{label}</Label>
          <NumberField.Group>
            <NumberField.DecrementButton />
            <NumberField.Input className="text-center" />
            <NumberField.IncrementButton />
          </NumberField.Group>
        </NumberField>
        <span className="hint">{t("rules.form.days")}</span>
      </div>
    </OptionalFilter>
  );
};
