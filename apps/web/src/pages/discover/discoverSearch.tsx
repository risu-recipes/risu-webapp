import type { FC } from "react";
import { SearchField } from "@heroui/react";
import { SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { SearchFieldButton } from "../../components/searchFieldButton/searchFieldButton";
import { useBlurOnScroll } from "../../hooks/useBlurOnScroll";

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
      <SearchField fullWidth aria-label={t("discover.searchLabel")} value={value} onChange={onChange}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input className="min-w-0" placeholder={placeholder} />
          <SearchField.ClearButton />
          {onOpenSheet && (
            <SearchFieldButton className="me-1 shrink-0" isIconOnly size="sm" variant="ghost" aria-label={t("discover.filterAndSort")} onPress={onOpenSheet}>
              <SlidersHorizontal />
            </SearchFieldButton>
          )}
        </SearchField.Group>
      </SearchField>
    </div>
  );
};
