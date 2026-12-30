import type { FC, PropsWithChildren } from "react";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";

interface OptionalFilterProps {
  label: string;
  description?: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

export const OptionalFilter: FC<PropsWithChildren<OptionalFilterProps>> = ({ label, description, isOn, onChange, children }) => (
  <div className="flex flex-col gap-3">
    <SwitchRow label={label} description={description} isSelected={isOn} onChange={onChange} />
    {isOn && children}
  </div>
);
