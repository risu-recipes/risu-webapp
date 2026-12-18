import type { LucideIcon } from "lucide-react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

interface IconPickerProps<Id extends string> {
  /** Names the group for screen readers */
  label: string;
  options: { id: Id; icon: LucideIcon; label: string }[];
  /** An id that is not among the options (an icon this app has no drawing for yet) selects none */
  value: string;
  onChange: (id: Id) => void;
  /** Tailwind grid columns, e.g. "grid-cols-5" */
  columns: string;
}

/** A grid of icon buttons, one of which is chosen. */
export function IconPicker<Id extends string>({ label, options, value, onChange, columns }: IconPickerProps<Id>) {
  return (
    <ToggleButtonGroup
      isDetached
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      className={`grid w-full gap-2 ${columns}`}
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [key] = keys;
        if (key !== undefined) onChange(String(key) as Id);
      }}
    >
      {options.map(({ id, icon: Icon, label: optionLabel }) => (
        <ToggleButton key={id} id={id} isIconOnly className="w-full" aria-label={optionLabel}>
          <Icon />
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
