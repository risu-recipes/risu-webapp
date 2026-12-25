import type { FC } from "react";
import { maxSearchLength } from "@risu/shared/schemaParts";
import { SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { SearchFieldButton } from "@/components/fields/searchFieldButton/searchFieldButton";
import { useBlurOnScroll } from "@/hooks/useBlurOnScroll";

interface DiscoverSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Hidden for collections, which have no sort or language to choose */
  onOpenSheet?: () => void;
}

export const DiscoverSearch: FC<DiscoverSearchProps> = ({ value, onChange, placeholder, onOpenSheet }) => {
  const { t } = useTranslation("community");
  const ref = useRef<HTMLDivElement>(null);
  useBlurOnScroll(ref);
  return (
    // `contents` keeps the layout as if the search field stood here alone
    <div ref={ref} className="contents">
      <SearchBox label={t("discover.searchLabel")} placeholder={placeholder} value={value} onChange={onChange} maxLength={maxSearchLength}>
        {onOpenSheet && (
          <SearchFieldButton className="me-1 shrink-0" isIconOnly size="sm" variant="ghost" aria-label={t("discover.filterAndSort")} onPress={onOpenSheet}>
            <SlidersHorizontal />
          </SearchFieldButton>
        )}
      </SearchBox>
    </div>
  );
};
