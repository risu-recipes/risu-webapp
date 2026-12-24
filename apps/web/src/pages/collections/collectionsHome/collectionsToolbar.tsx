import type { FC } from "react";
import type { CollectionsSource } from "../../../utils/collections/collectionList";
import { SearchField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { COLLECTION_SOURCES } from "../../../utils/collections/collectionList";
import { DiscoverLink } from "../../discover/discoverLink";
import { CookLink } from "../../whatCanICook/cookLink";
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
      <ChipGroup
        selectionMode="single"
        layout="scroll"
        isLabelHidden
        label={t("collections.filters")}
        leading={(
          <>
            <CollectionsChip isSelected />
            <CookLink from="mine" />
          </>
        )}
        options={COLLECTION_SOURCES.filter((id) => id !== "household" || hasHousehold || source === "household").map((id) => ({ id, label: t(`collections.${id}`) }))}
        value={source}
        onChange={(id) => onSourceChange(id as CollectionsSource)}
      />
    </div>
  );
};
