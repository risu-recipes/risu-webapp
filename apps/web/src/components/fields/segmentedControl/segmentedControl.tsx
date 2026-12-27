import { ChipGroup } from "../chipGroup/chipGroup";

interface SegmentedControlProps<Id extends string> {
  label: string;
  options: { id: Id; label: string }[];
  value: Id | null;
  onChange: (id: Id) => void;
  isDisabled?: boolean;
}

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
