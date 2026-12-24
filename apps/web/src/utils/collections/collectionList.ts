import type { Collection, CollectionListItem, CollectionStub } from "@risu/shared/collection";
import type { MoveDirection } from "../listOps";
import { textSearch } from "@risu/shared/text";
import { moveId, moveIdTo } from "../listOps";

export type CollectionsSource = "all" | "mine" | "household" | "saved";

export const COLLECTION_SOURCES: CollectionsSource[] = ["all", "mine", "household", "saved"];

export const isStub = (item: CollectionListItem): item is CollectionStub => "available" in item;

/** One a household member shared with the viewer's household: someone else's, and not one the viewer saved */
export const isHouseholdItem = (item: CollectionListItem, viewerId: string | undefined): boolean => !isStub(item) && item.owner.id !== viewerId && item.visibility === "household";

/** Saved means someone else's public one, whether still readable or a stub */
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

export type EmptyKind = "search" | "household" | "saved" | "none";

/** Why no collection shows: the search finds none, none is shared by the household or saved, or there is none at all */
export function emptyKind(shownCount: number, totalCount: number, source: CollectionsSource, search: string): EmptyKind | undefined {
  if (shownCount > 0) return undefined;
  if (search.trim()) return "search";
  if (source === "household" || source === "saved") return source;
  // Someone with saved ones only sees the "New collection" tile under "Mine", which says enough
  return totalCount === 0 ? "none" : undefined;
}

export function countSaved(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isSavedItem(item, viewerId)).length;
}

export function countHousehold(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isHouseholdItem(item, viewerId)).length;
}

/** What `PUT /collections/:id/order` wants after a move: every entry, so the ones the owner cannot open follow the visible ones */
export function orderAfterMove(collection: Pick<Collection, "recipes" | "unavailableRecipeIds">, recipeId: string, direction: MoveDirection): string[] {
  const visible = collection.recipes.map((recipe) => recipe.id);
  return [...moveId(visible, recipeId, direction), ...collection.unavailableRecipeIds];
}

/** The same for a recipe dropped at index `to` among the visible ones */
export function orderAfterMoveTo(collection: Pick<Collection, "recipes" | "unavailableRecipeIds">, recipeId: string, to: number): string[] {
  const visible = collection.recipes.map((recipe) => recipe.id);
  return [...moveIdTo(visible, recipeId, to), ...collection.unavailableRecipeIds];
}
