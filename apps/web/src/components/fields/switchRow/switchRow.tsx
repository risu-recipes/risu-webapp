import type { FC, ReactNode } from "react";
import { Description, Label, Switch } from "@heroui/react";

interface SwitchRowProps {
  label: string;
  /** Under the label */
  description?: ReactNode;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
  className?: string;
}

/** A setting that is on or off: the text on the left, the switch at the end of the row. */
export const SwitchRow: FC<SwitchRowProps> = ({ label, description, isSelected, onChange, isDisabled, className }) => (
  <Switch className={className ? `switch--row ${className}` : "switch--row"} isSelected={isSelected} isDisabled={isDisabled} onChange={onChange}>
    <Switch.Content>
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      <Label className="row-title">{label}</Label>
    </Switch.Content>
    {description && <Description>{description}</Description>}
  </Switch>
);
