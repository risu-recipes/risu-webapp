import type { FC } from "react";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";

interface SaveToggleProps {
  isSaved: boolean;
  label: string;
  isDisabled?: boolean;
  /** Opens a sheet, so it has no pressed state */
  opensSheet?: boolean;
  onToggle: () => void;
}

/** Place inside a relative wrapper next to the card's link */
export const SaveToggle: FC<SaveToggleProps> = ({ isSaved, label, isDisabled, opensSheet, onToggle }) => (
  <Button isIconOnly size="sm" variant="secondary" className="photo-action" aria-label={label} aria-pressed={opensSheet ? undefined : isSaved} aria-haspopup={opensSheet ? "dialog" : undefined} isDisabled={isDisabled} onPress={onToggle}>
    <Bookmark className={isSaved ? "text-accent fill-current" : undefined} />
  </Button>
);
