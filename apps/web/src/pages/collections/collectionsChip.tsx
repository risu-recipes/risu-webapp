import type { FC } from "react";
import { ToggleButton } from "@heroui/react";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

interface CollectionsChipProps {
  /** On: the list shows collections, and pressing it goes back to the recipes */
  isSelected: boolean;
  /** "Collections" when left out */
  label?: string;
  /** Switches the recipe list (`/?view=collections`) when left out */
  onToggle?: () => void;
}

/** The first chip of the recipe list and of Discover: switches between recipes and collections */
export const CollectionsChip: FC<CollectionsChipProps> = ({ isSelected, label, onToggle }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  return (
    <ToggleButton
      isIconOnly
      className="chip-toggle shrink-0"
      aria-label={label ?? t("collections.collectionsChip")}
      isSelected={isSelected}
      onChange={onToggle ?? (() => navigate(isSelected ? "/" : "/?view=collections"))}
    >
      <Library />
    </ToggleButton>
  );
};
