import type { FC } from "react";
import { Button, SearchField } from "@heroui/react";
import { SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";

interface DiscoverSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Hidden for collections, which have no sort or language to choose */
  onOpenSheet?: () => void;
}

export const DiscoverSearch: FC<DiscoverSearchProps> = ({ value, onChange, placeholder, onOpenSheet }) => {
  const { t } = useTranslation("community");
  return (
    <SearchField fullWidth aria-label={t("discover.searchLabel")} value={value} onChange={onChange}>
      <SearchField.Group>
        <SearchField.SearchIcon />
        <SearchField.Input className="min-w-0" placeholder={placeholder} />
        <SearchField.ClearButton />
        {onOpenSheet && (
          <Button className="me-1 shrink-0" isIconOnly size="sm" variant="ghost" aria-label={t("discover.filterAndSort")} onPress={onOpenSheet}>
            <SlidersHorizontal />
          </Button>
        )}
      </SearchField.Group>
    </SearchField>
  );
};
