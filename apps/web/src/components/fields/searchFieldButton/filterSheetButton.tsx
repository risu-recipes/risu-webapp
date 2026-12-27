import type { FC } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SearchFieldButton } from "./searchFieldButton";

interface FilterSheetButtonProps {
  /** Something in the sheet narrows the list: a dot says so, as nothing else on the page does */
  isActive: boolean;
  onPress: () => void;
}

/** The button in the search field of a recipe list that opens its filter and sort sheet. */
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
