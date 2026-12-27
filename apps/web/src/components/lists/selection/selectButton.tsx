import type { FC, RefObject } from "react";
import { Button } from "@heroui/react";
import { ListChecks } from "lucide-react";

interface SelectButtonProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  label: string;
  className?: string;
  onPress: () => void;
}

/** On a phone a long press does it too */
export const SelectButton: FC<SelectButtonProps> = ({ buttonRef, label, className, onPress }) => (
  <Button ref={buttonRef} isIconOnly variant="ghost" className={`-my-3 ${className ?? ""}`} aria-label={label} onPress={onPress}>
    <ListChecks />
  </Button>
);
