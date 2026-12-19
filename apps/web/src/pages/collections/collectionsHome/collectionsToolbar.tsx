import type { FC } from "react";
import type { CollectionsSource } from "../../../utils/collections/collectionList";
import { SearchField, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { COLLECTION_SOURCES } from "../../../utils/collections/collectionList";
import { DiscoverLink } from "../../discover/discoverLink";
import { CollectionsChip } from "../collectionsChip";

interface CollectionsToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  source: CollectionsSource;
  onSourceChange: (source: CollectionsSource) => void;
  /** Whether other members of the household share collections; the household chip is only there then */
  hasHousehold: boolean;
}

/** Search, the compass, and the chips of the collections view of the recipe list. */
export const CollectionsToolbar: FC<CollectionsToolbarProps> = ({ search, onSearchChange, source, onSourceChange, hasHousehold }) => {
  const { t } = useTranslation("community");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <SearchField fullWidth className="min-w-0 flex-1" aria-label={t("collections.search")} value={search} onChange={onSearchChange}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("collections.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <DiscoverLink />
      </div>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <CollectionsChip isSelected />
        <ToggleButtonGroup
          isDetached
          aria-label={t("collections.filters")}
          selectionMode="single"
          disallowEmptySelection
          className="w-max"
          selectedKeys={[source]}
          onSelectionChange={(keys) => {
            const [id] = [...keys].map(String);
            if (id) onSourceChange(id as CollectionsSource);
          }}
        >
          {COLLECTION_SOURCES.filter((id) => id !== "household" || hasHousehold || source === "household").map((id) => (
            <ToggleButton key={id} id={id}>{t(`collections.${id}`)}</ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
    </div>
  );
};
