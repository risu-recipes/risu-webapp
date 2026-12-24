import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";

interface ActionTileProps {
  icon: ReactNode;
  title: string;
  /** A short line under the title, e.g. "Today" */
  note?: string;
  isDisabled?: boolean;
  onPress: () => void;
}

/** One of the daily actions at the top of the recipe's sheet. Put them side by side in `.action-tiles`. */
export const ActionTile: FC<ActionTileProps> = ({ icon, title, note, isDisabled, onPress }) => (
  <Button variant="secondary" className="action-tile" isDisabled={isDisabled} onPress={onPress}>
    {icon}
    <span className="action-tile__text">
      {title}
      {note && <span className="text-muted">{` ${note}`}</span>}
    </span>
  </Button>
);
