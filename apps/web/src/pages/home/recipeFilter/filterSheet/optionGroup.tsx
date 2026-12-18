import type { FC } from "react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

interface OptionGroupProps {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  fullWidth?: boolean;
}

/**
 * Labelled single-select toggle group where one option is always selected.
 * Full width renders as a segmented control, otherwise as separate chips.
 */
export const OptionGroup: FC<OptionGroupProps> = ({
  label,
  options,
  value,
  onChange,
  fullWidth,
}) => (
  <div className="flex flex-col gap-2">
    <p className="section-label">{label}</p>
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      fullWidth={fullWidth}
      isDetached={!fullWidth}
      className={fullWidth ? undefined : "flex-wrap justify-start"}
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [id] = [...keys];
        if (id !== undefined) onChange(String(id));
      }}
    >
      {options.map((option, index) => (
        <ToggleButton key={option.id} id={option.id}>
          {fullWidth && index > 0 && <ToggleButtonGroup.Separator />}
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  </div>
);
