import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";

interface SelectionBarButtonProps {
  icon: ReactNode;
  label: string;
  isDisabled: boolean;
  /** The action started here is still running after its sheet closed */
  isPending?: boolean;
  onPress: () => void;
}

export const SelectionBarButton: FC<SelectionBarButtonProps> = ({ icon, label, isDisabled, isPending, onPress }) => (
  <Button variant="ghost" className="selection-bar__item" isDisabled={isDisabled} isPending={isPending} onPress={onPress}>
    {icon}
    {label}
  </Button>
);
