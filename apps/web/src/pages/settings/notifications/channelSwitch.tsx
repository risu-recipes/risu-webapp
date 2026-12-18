import type { FC } from "react";
import { Description, Label, Switch } from "@heroui/react";

interface ChannelSwitchProps {
  label: string;
  description: string;
  isSelected: boolean;
  isDisabled: boolean;
  onChange: (value: boolean) => void;
}

/** A row of a list with a switch on the right. */
export const ChannelSwitch: FC<ChannelSwitchProps> = ({ label, description, isSelected, isDisabled, onChange }) => (
  <Switch className="switch--row border-separator border-b px-4 py-3 last:border-b-0" isSelected={isSelected} isDisabled={isDisabled} onChange={onChange}>
    <Switch.Content>
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      <Label>{label}</Label>
    </Switch.Content>
    <Description>{description}</Description>
  </Switch>
);
