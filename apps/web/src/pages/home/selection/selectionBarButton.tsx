import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";

interface SelectionBarButtonProps {
  icon: ReactNode;
  label: string;
  isDisabled: boolean;
  /** What was started here is still running, after its sheet has closed */
  isPending?: boolean;
  onPress: () => void;
}

/** A button of the bar for the selected recipes: like a tab on phones, with its text beside the icon on wide screens */
export const SelectionBarButton: FC<SelectionBarButtonProps> = ({ icon, label, isDisabled, isPending, onPress }) => (
  <Button variant="ghost" className="selection-bar__item" isDisabled={isDisabled} isPending={isPending} onPress={onPress}>
    {icon}
    {label}
  </Button>
);
