import type { FC, PropsWithChildren } from "react";
import { Label, Switch } from "@heroui/react";

interface OptionalFilterProps {
  label: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** A filter that is off until its switch is on; the control for its value shows only then. */
export const OptionalFilter: FC<PropsWithChildren<OptionalFilterProps>> = ({ label, isOn, onChange, children }) => (
  <div className="flex flex-col gap-3">
    <Switch className="switch--row" isSelected={isOn} onChange={onChange}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label>{label}</Label>
      </Switch.Content>
    </Switch>
    {isOn && children}
  </div>
);
