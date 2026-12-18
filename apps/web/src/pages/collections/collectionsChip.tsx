import type { FC } from "react";
import { ToggleButton } from "@heroui/react";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

interface CollectionsChipProps {
  /** On: the list shows collections, and pressing it goes back to the recipes */
  isSelected: boolean;
}

/** The first chip of the recipe list: switches between recipes and collections (`/?view=collections`). */
export const CollectionsChip: FC<CollectionsChipProps> = ({ isSelected }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  return (
    <ToggleButton
      isIconOnly
      className="chip-toggle shrink-0"
      aria-label={t("collections.collectionsChip")}
      isSelected={isSelected}
      onChange={() => navigate(isSelected ? "/" : "/?view=collections")}
    >
      <Library />
    </ToggleButton>
  );
};
