import type { FC, PropsWithChildren } from "react";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";

interface OptionalFilterProps {
  label: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** A filter that is off until its switch is on; the control for its value shows only then. */
export const OptionalFilter: FC<PropsWithChildren<OptionalFilterProps>> = ({ label, isOn, onChange, children }) => (
  <div className="flex flex-col gap-3">
    <SwitchRow label={label} isSelected={isOn} onChange={onChange} />
    {isOn && children}
  </div>
);
