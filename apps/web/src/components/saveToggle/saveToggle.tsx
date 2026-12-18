import type { FC } from "react";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";

interface SaveToggleProps {
  isSaved: boolean;
  /** What the button does, already in the app language: "Save Soup" or "Remove Soup from saved" */
  label: string;
  isDisabled?: boolean;
  onToggle: () => void;
}

/** Bookmark button in the corner of a card; place it inside a `relative` wrapper next to the card's link. */
export const SaveToggle: FC<SaveToggleProps> = ({ isSaved, label, isDisabled, onToggle }) => (
  <Button isIconOnly size="sm" variant="secondary" className="photo-action" aria-label={label} aria-pressed={isSaved} isDisabled={isDisabled} onPress={onToggle}>
    <Bookmark className={isSaved ? "text-accent fill-current" : undefined} />
  </Button>
);
