import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { NUMBER_FIELD_FORMAT } from "@/utils/numberUtils";
import { DecimalInput } from "../decimalInput/decimalInput";

interface ServingsFieldProps {
  /** Names the field for screen readers */
  label: string;
  servings: number;
  onChange: (servings: number) => void;
  /** What the servings count, e.g. "cake" or "g"; shown next to the field */
  unit?: string;
  /** Stands before the number, e.g. "×" when the field is a factor and not servings */
  prefix?: string;
  /** The smallest value and the size of a step; whole servings from 1 by default */
  minValue?: number;
  step?: number;
}

/** Number of servings of a recipe on the list, with minus and plus. */
export const ServingsField: FC<ServingsFieldProps> = ({ label, servings, onChange, unit, prefix, minValue = 1, step = 1 }) => (
  <span className="flex min-w-0 items-center gap-2">
    {prefix && <span className="hint" aria-hidden="true">{prefix}</span>}
    {/* An emptied field reports NaN: the last number stays, and the field shows it again when it is left */}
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
