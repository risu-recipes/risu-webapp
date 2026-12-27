import type { CollectionListItem, CollectionStub, CollectionSummary } from "@risu/shared/collection";
import { textSearch } from "@risu/shared/text";

export type CollectionsSource = "all" | "mine" | "household" | "saved";

export const COLLECTION_SOURCES: CollectionsSource[] = ["all", "mine", "household", "saved"];

export const isStub = (item: CollectionListItem): item is CollectionStub => "available" in item;

export const isHouseholdItem = (item: CollectionListItem, viewerId: string | undefined): boolean => !isStub(item) && item.owner.id !== viewerId && item.visibility === "household";

/** Saved means someone else's public one, readable or a stub */
export const isSavedItem = (item: CollectionListItem, viewerId: string | undefined): boolean => isStub(item) || (item.owner.id !== viewerId && !isHouseholdItem(item, viewerId));

const matchesSource = (item: CollectionListItem, source: CollectionsSource, viewerId: string | undefined): boolean => {
  switch (source) {
    case "all":
      return true;
    case "saved":
      return isSavedItem(item, viewerId);
    case "household":
      return isHouseholdItem(item, viewerId);
    case "mine":
      return !isStub(item) && item.owner.id === viewerId;
  }
};

export function filterCollections(items: CollectionListItem[], source: CollectionsSource, viewerId: string | undefined, search: string): CollectionListItem[] {
  const hasSearched = textSearch(search);
  return items.filter((item) => matchesSource(item, source, viewerId) && hasSearched(item.name));
}

export type EmptyKind = "search" | "household" | "saved" | "mine" | "none";

export function emptyKind(shownCount: number, totalCount: number, source: CollectionsSource, search: string): EmptyKind | undefined {
  if (shownCount > 0) return undefined;
  if (search.trim()) return "search";
  if (totalCount === 0 || source === "all") return "none";
  return source;
}

export function countSaved(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isSavedItem(item, viewerId)).length;
}

export function countHousehold(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isHouseholdItem(item, viewerId)).length;
}

export interface CollectionParts {
  all: CollectionListItem[];
  own: CollectionSummary[];
  /** Other people's collections the viewer saved, including ones that are gone */
  saved: CollectionListItem[];
  household: CollectionListItem[];
}

export function collectionPartsOf(selected: CollectionListItem[], viewerId: string | undefined): CollectionParts {
  const own = selected.filter((item): item is CollectionSummary => !isStub(item) && item.owner.id === viewerId);
  const others = selected.filter((item) => isStub(item) || item.owner.id !== viewerId);
  const isSaved = (item: CollectionListItem) => isStub(item) || item.saved;
  return { all: selected, own, saved: others.filter(isSaved), household: others.filter((item) => !isSaved(item)) };
}
