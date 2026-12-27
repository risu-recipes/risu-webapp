import type { TintId } from "@risu/shared/visuals";
import type { LucideIcon } from "lucide-react";
import { tintChipProps } from "@/utils/recipeUtils/tintChip";
import { ChipGroup } from "../chipGroup/chipGroup";

interface IconPickerProps<Id extends string> {
  label: string;
  options: { id: Id; icon: LucideIcon; label: string }[];
  /** An id that is not among the options (an icon this app has no drawing for yet) selects none */
  value: string;
  onChange: (id: Id) => void;
  columns: string;
  tint?: TintId;
}

export function IconPicker<Id extends string>({ label, options, value, onChange, columns, tint }: IconPickerProps<Id>) {
  return (
    <ChipGroup
      selectionMode="single"
      layout="grid"
      columns={columns}
      isLabelHidden
      label={label}
      options={options.map(({ id, icon: Icon, label: optionLabel }) => ({ id, label: optionLabel, icon: <Icon />, isIconOnly: true, ...(tint && { chipProps: tintChipProps(tint) }) }))}
      value={value}
      onChange={(id) => onChange(id as Id)}
    />
  );
}
