import type { FC } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SearchFieldButton } from "./searchFieldButton";

interface FilterSheetButtonProps {
  /** The dot is the only sign that filters are on */
  isActive: boolean;
  onPress: () => void;
}

export const FilterSheetButton: FC<FilterSheetButtonProps> = ({ isActive, onPress }) => {
  const { t } = useTranslation("common");
  return (
    <SearchFieldButton
      className="relative me-1 shrink-0"
      isIconOnly
      size="sm"
      variant="ghost"
      aria-label={isActive ? t("recipeSheetFilter.openActive") : t("recipeSheetFilter.open")}
      onPress={onPress}
    >
      <SlidersHorizontal />
      {isActive && <span className="filter-active-dot" data-testid="filter-active-dot" aria-hidden />}
    </SearchFieldButton>
  );
};
