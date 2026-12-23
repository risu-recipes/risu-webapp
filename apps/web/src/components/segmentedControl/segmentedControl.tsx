import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

interface SegmentedControlProps<Id extends string> {
  /** Names the group for screen readers */
  label: string;
  options: { id: Id; label: string }[];
  /** Null while nothing is chosen yet */
  value: Id | null;
  onChange: (id: Id) => void;
  isDisabled?: boolean;
}

/** One choice out of a few, as a row of buttons filling the width. */
export function SegmentedControl<Id extends string>({ label, options, value, onChange, isDisabled }: SegmentedControlProps<Id>) {
  return (
    <ToggleButtonGroup
      fullWidth
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      isDisabled={isDisabled}
      selectedKeys={new Set(value === null ? [] : [value])}
      onSelectionChange={(keys) => {
        const [next] = keys;
        if (next !== undefined) onChange(String(next) as Id);
      }}
    >
      {options.map((option, index) => (
        <ToggleButton key={option.id} id={option.id}>
          {index > 0 && <ToggleButtonGroup.Separator />}
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
