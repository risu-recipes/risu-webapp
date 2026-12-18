import type { FC, ReactNode } from "react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

interface ChipGroupProps {
  /** The heading, also what names the group for screen readers */
  label: string;
  options: { id: string; label: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** Shown under the chips: a hint or the error */
  note?: ReactNode;
  /** Chips spread over the full width (the seven weekdays) */
  isEven?: boolean;
}

/** Chips of which any number can be on. */
export const ChipGroup: FC<ChipGroupProps> = ({ label, options, value, onChange, note, isEven }) => (
  <div className="flex flex-col gap-2">
    <p className="section-label">{label}</p>
    <ToggleButtonGroup
      isDetached
      aria-label={label}
      selectionMode="multiple"
      fullWidth={isEven}
      className={isEven ? "flex-nowrap justify-between" : "flex-wrap justify-start"}
      selectedKeys={value}
      onSelectionChange={(keys) => onChange([...keys].map(String))}
    >
      {options.map((option) => (
        <ToggleButton key={option.id} id={option.id} className={isEven ? "min-w-0 flex-1 px-0" : undefined}>
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
    {note}
  </div>
);
