import type { FC } from "react";
import { maxSearchLength } from "@risu/shared/schemaParts";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { FilterSheetButton } from "@/components/fields/searchFieldButton/filterSheetButton";
import { useBlurOnScroll } from "@/hooks/useBlurOnScroll";

interface DiscoverSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Whether something in the sheet narrows the list */
  isFiltered: boolean;
  /** Hidden for collections, which have nothing to choose there */
  onOpenSheet?: () => void;
}

export const DiscoverSearch: FC<DiscoverSearchProps> = ({ value, onChange, placeholder, isFiltered, onOpenSheet }) => {
  const { t } = useTranslation("community");
  const ref = useRef<HTMLDivElement>(null);
  useBlurOnScroll(ref);
  return (
    // `contents` keeps the layout as if the search field stood here alone
    <div ref={ref} className="contents">
      <SearchBox label={t("discover.searchLabel")} placeholder={placeholder} value={value} onChange={onChange} maxLength={maxSearchLength}>
        {onOpenSheet && <FilterSheetButton isActive={isFiltered} onPress={onOpenSheet} />}
      </SearchBox>
    </div>
  );
};
