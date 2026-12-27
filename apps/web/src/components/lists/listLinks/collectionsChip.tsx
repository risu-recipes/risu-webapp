import type { FC } from "react";
import { ToggleButton } from "@heroui/react";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

interface CollectionsChipProps {
  isSelected: boolean;
  label?: string;
  /** Switches /?view=collections when left out */
  onToggle?: () => void;
}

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
