import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { NUMBER_FIELD_FORMAT } from "@/utils/numberUtils";
import { DecimalInput } from "../decimalInput/decimalInput";

interface ServingsFieldProps {
  label: string;
  servings: number;
  onChange: (servings: number) => void;
  unit?: string;
  /** e.g. "×" for a factor */
  prefix?: string;
  minValue?: number;
  step?: number;
}

export const ServingsField: FC<ServingsFieldProps> = ({ label, servings, onChange, unit, prefix, minValue = 1, step = 1 }) => (
  <span className="flex min-w-0 items-center gap-2">
    {prefix && <span className="hint" aria-hidden="true">{prefix}</span>}
    {/* An emptied field reports NaN: keep the last number */}
    <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={minValue} step={step} value={servings} onChange={(value) => !Number.isNaN(value) && onChange(value)}>
      <Label className="sr-only">{label}</Label>
      <NumberField.Group>
        <NumberField.DecrementButton />
        <DecimalInput className="w-12 text-center font-bold" />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>
    {unit && <span className="hint max-w-20 truncate">{unit}</span>}
  </span>
);
