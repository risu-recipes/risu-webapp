import type { FC } from "react";
import { Switch } from "@heroui/react";

interface ChannelSwitchProps {
  /** Names the switch for screen readers: the event and the channel */
  label: string;
  isSelected: boolean;
  isDisabled: boolean;
  onChange: (value: boolean) => void;
}

/** One compact switch in an event row, under the "App" or "Email" column. */
export const ChannelSwitch: FC<ChannelSwitchProps> = ({ label, isSelected, isDisabled, onChange }) => (
  <Switch aria-label={label} isSelected={isSelected} isDisabled={isDisabled} onChange={onChange}>
    <Switch.Content>
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
    </Switch.Content>
  </Switch>
);
