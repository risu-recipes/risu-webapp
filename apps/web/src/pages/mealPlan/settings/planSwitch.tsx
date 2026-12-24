import type { FC } from "react";
import { Description, Label, Switch } from "@heroui/react";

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
    <Switch className="switch--row" isSelected={isSelected} isDisabled={isDisabled} onChange={onChange}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label className="row-title">{label}</Label>
      </Switch.Content>
      {hint && <Description className="hint">{hint}</Description>}
    </Switch>
  </div>
);
