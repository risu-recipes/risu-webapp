import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { useId } from "react";

interface KeepRowProps {
  label: string;
  hint?: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}

/** How many copies of a kind are kept, with minus and plus. */
export const KeepRow: FC<KeepRowProps> = ({ label, hint, value, max, onChange }) => {
  const hintId = useId();
  return (
    <div className="list-row min-h-14 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="row-title">{label}</p>
        {hint && <p id={hintId} className="hint">{hint}</p>}
      </div>
      <NumberField className="w-32 shrink-0" aria-describedby={hint && hintId} minValue={1} maxValue={max} step={1} value={value} onChange={(next) => !Number.isNaN(next) && next !== value && onChange(next)}>
        <Label className="sr-only">{label}</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input className="px-1 text-center font-bold" />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>
    </div>
  );
};
