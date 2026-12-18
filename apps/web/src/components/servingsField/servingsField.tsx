import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { NUMBER_FIELD_FORMAT } from "../../utils/numberUtils";
import { DecimalInput } from "../decimalInput/decimalInput";

interface ServingsFieldProps {
  /** Names the field for screen readers */
  label: string;
  servings: number;
  onChange: (servings: number) => void;
  /** What the servings count, e.g. "cake" or "g"; shown next to the field */
  unit?: string;
}

/** Number of servings of a recipe on the list, with minus and plus. */
export const ServingsField: FC<ServingsFieldProps> = ({ label, servings, onChange, unit }) => (
  <span className="flex items-center gap-2">
    <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={1} value={servings} onChange={onChange}>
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
