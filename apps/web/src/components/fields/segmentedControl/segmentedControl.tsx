import { ChipGroup } from "../chipGroup/chipGroup";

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
    <ChipGroup
      selectionMode="single"
      layout="segmented"
      isLabelHidden
      label={label}
      options={options}
      value={value ?? ""}
      onChange={(id) => onChange(id as Id)}
      isDisabled={isDisabled}
    />
  );
}
