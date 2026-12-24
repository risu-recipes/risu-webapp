import type { FC, ReactNode } from "react";
import type { CollectionsSource } from "@/utils/collections/collectionList";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { CollectionsChip } from "@/components/lists/listLinks/collectionsChip";
import { CookLink } from "@/components/lists/listLinks/cookLink";
import { DiscoverLink } from "@/components/lists/listLinks/discoverLink";
import { COLLECTION_SOURCES } from "@/utils/collections/collectionList";

interface CollectionsToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  source: CollectionsSource;
  onSourceChange: (source: CollectionsSource) => void;
  /** Whether other members of the household share collections; the household chip is only there then */
  hasHousehold: boolean;
  /** There are no collections at all, so nothing to filter */
  isEmpty: boolean;
  /** While collections are selected: stands in for the search field, and the chips that lead elsewhere are left out */
  selectionHeader?: ReactNode;
}

/** Search, the compass, and the chips of the collections view of the recipe list. */
export const CollectionsToolbar: FC<CollectionsToolbarProps> = ({ search, onSearchChange, source, onSourceChange, hasHousehold, isEmpty, selectionHeader }) => {
  const { t } = useTranslation("community");
  const viewChips = (
    <>
      <CollectionsChip isSelected />
      <CookLink from="mine" />
    </>
  );
  return (
    // No box around it: the header of a selection stays on screen as long as the list does
    <>
      {selectionHeader || (
        <div className="flex gap-2">
          <SearchBox className="min-w-0 flex-1" label={t("collections.search")} value={search} onChange={onSearchChange} />
          <DiscoverLink />
        </div>
      )}
      {isEmpty ? (
        <div className="scroll-row -mx-5 flex gap-2 px-5 pb-1">
          <div className="flex shrink-0">{viewChips}</div>
        </div>
      ) : (
        <ChipGroup
          selectionMode="single"
          layout="scroll"
          isLabelHidden
          label={t("collections.filters")}
          leading={!selectionHeader && viewChips}
          options={COLLECTION_SOURCES.filter((id) => id !== "household" || hasHousehold || source === "household").map((id) => ({ id, label: t(`collections.${id}`) }))}
          value={source}
          onChange={(id) => onSourceChange(id as CollectionsSource)}
        />
      )}
    </>
  );
};
