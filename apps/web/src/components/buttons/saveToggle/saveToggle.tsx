import type { FC } from "react";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";

interface SaveToggleProps {
  isSaved: boolean;
  /** What the button does, already in the app language: "Save Soup" or "Remove Soup from saved" */
  label: string;
  isDisabled?: boolean;
  /** The button opens a sheet instead of saving at once: it then has no pressed state of its own */
  opensSheet?: boolean;
  onToggle: () => void;
}

/** Bookmark button in the corner of a card; place it inside a `relative` wrapper next to the card's link. */
export const SaveToggle: FC<SaveToggleProps> = ({ isSaved, label, isDisabled, opensSheet, onToggle }) => (
  <Button isIconOnly size="sm" variant="secondary" className="photo-action" aria-label={label} aria-pressed={opensSheet ? undefined : isSaved} aria-haspopup={opensSheet ? "dialog" : undefined} isDisabled={isDisabled} onPress={onToggle}>
    <Bookmark className={isSaved ? "text-accent fill-current" : undefined} />
  </Button>
);
