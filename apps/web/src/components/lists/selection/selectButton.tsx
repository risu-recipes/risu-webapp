import type { FC, RefObject } from "react";
import { Button } from "@heroui/react";
import { ListChecks } from "lucide-react";

interface SelectButtonProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  /** "Select recipes" */
  label: string;
  className?: string;
  onPress: () => void;
}

/** Starts selecting items of a list with none selected; on a phone a long press on one does it as well */
export const SelectButton: FC<SelectButtonProps> = ({ buttonRef, label, className, onPress }) => (
  // A full tap target that takes no more room than the line of text it is in
  <Button ref={buttonRef} isIconOnly variant="ghost" className={`-my-3 ${className ?? ""}`} aria-label={label} onPress={onPress}>
    <ListChecks />
  </Button>
);
