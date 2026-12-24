import type { FC } from "react";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";

interface PlanSwitchProps {
  label: string;
  /** One short line, where the label alone is unclear */
  hint?: string;
  isSelected: boolean;
  isDisabled: boolean;
  onChange: (isSelected: boolean) => void;
}

/** A plan setting that is on or off, as a row of the planning card. */
export const PlanSwitch: FC<PlanSwitchProps> = ({ label, hint, isSelected, isDisabled, onChange }) => (
  <div className="list-row min-h-14 px-4 py-2.5">
    <SwitchRow
      label={label}
      description={hint && <span className="hint">{hint}</span>}
      isSelected={isSelected}
      isDisabled={isDisabled}
      onChange={onChange}
    />
  </div>
);
