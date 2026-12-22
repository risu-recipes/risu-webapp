import type { FC } from "react";
import { Description, Label, NumberField } from "@heroui/react";
import { DecimalInput } from "../../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../../utils/numberUtils";
import { fieldNumber } from "../utils/foodForm";

interface OptionalNumberFieldProps {
  label: string;
  /** Null shows an empty field */
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string;
  className?: string;
}

/** A number that may be unknown: emptying the field gives null. Takes "." and "," as the decimal separator */
export const OptionalNumberField: FC<OptionalNumberFieldProps> = ({ label, value, onChange, hint, className }) => (
  <NumberField className={className} formatOptions={NUMBER_FIELD_FORMAT} minValue={0} value={value ?? Number.NaN} onChange={(next) => onChange(fieldNumber(next))}>
    <Label>{label}</Label>
    <NumberField.Group>
      <DecimalInput />
    </NumberField.Group>
    {hint && <Description>{hint}</Description>}
  </NumberField>
);
