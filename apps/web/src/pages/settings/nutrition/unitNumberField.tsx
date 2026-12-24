import type { FC } from "react";
import { Description, FieldError, Label, NumberField } from "@heroui/react";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";

interface UnitNumberFieldProps {
  label: string;
  /** NaN while empty */
  value: number;
  onChange: (value: number) => void;
  /** Shown after the number, "cm" */
  unit?: string;
  isLabelHidden?: boolean;
  /** The error text; marks the field invalid */
  error?: string;
  /** Marks the field invalid without a text of its own (the error is shown for the group) */
  isInvalid?: boolean;
  /** Shown under the field while it has no error */
  hint?: string;
}

/** A number with its unit at the end of the field; takes "." and "," as the decimal separator */
export const UnitNumberField: FC<UnitNumberFieldProps> = ({ label, value, onChange, unit, isLabelHidden, error, isInvalid, hint }) => (
  <NumberField fullWidth formatOptions={NUMBER_FIELD_FORMAT} minValue={0} value={value} onChange={onChange} isInvalid={!!error || isInvalid} className="min-w-0">
    <Label className={isLabelHidden ? "sr-only" : undefined}>{label}</Label>
    <NumberField.Group className={unit ? "grid-cols-[minmax(0,1fr)_auto]" : undefined}>
      <DecimalInput className={unit ? "min-w-0 pe-0" : "min-w-0"} />
      {unit && <span className="hint shrink-0 pe-3 text-sm" aria-hidden>{unit}</span>}
    </NumberField.Group>
    {error ? <FieldError>{error}</FieldError> : hint && <Description>{hint}</Description>}
  </NumberField>
);
