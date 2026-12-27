import type { FC, ReactNode } from "react";
import { Description, Label, Switch } from "@heroui/react";

interface SwitchRowProps {
  label: string;
  description?: ReactNode;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
  className?: string;
}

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
