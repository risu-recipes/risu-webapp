import type { Collection, CollectionListItem, CollectionStub, CollectionSummary } from "@risu/shared/collection";

export type CollectionsSource = "all" | "mine" | "saved";

export const COLLECTION_SOURCES: CollectionsSource[] = ["all", "mine", "saved"];

export const isStub = (item: CollectionListItem): item is CollectionStub => "available" in item;

/** Saved means someone else's, whether still readable or a stub */
export const isSavedItem = (item: CollectionListItem, viewerId: string | undefined): boolean => isStub(item) || item.owner.id !== viewerId;

export function filterCollections(items: CollectionListItem[], source: CollectionsSource, viewerId: string | undefined, search: string): CollectionListItem[] {
  const needle = search.trim().toLocaleLowerCase();
  return items.filter((item) => {
    if (source !== "all" && isSavedItem(item, viewerId) !== (source === "saved")) return false;
    return !needle || item.name.toLocaleLowerCase().includes(needle);
  });
}

/** Public collections have no server-side search, so the loaded ones are filtered by name */
export function filterByName<T extends Pick<CollectionSummary, "name">>(items: T[], search: string): T[] {
  const needle = search.trim().toLocaleLowerCase();
  return needle ? items.filter((item) => item.name.toLocaleLowerCase().includes(needle)) : items;
}

export function countSaved(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isSavedItem(item, viewerId)).length;
}

/** The ids with `id` moved one place; the same order when it cannot move */
export function moveId(ids: string[], id: string, direction: "up" | "down"): string[] {
  const from = ids.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** What `PUT /collections/:id/order` wants after a move: every entry, so the ones the owner cannot open follow the visible ones */
export function orderAfterMove(collection: Pick<Collection, "recipes" | "unavailableRecipeIds">, recipeId: string, direction: "up" | "down"): string[] {
  const visible = collection.recipes.map((recipe) => recipe.id);
  return [...moveId(visible, recipeId, direction), ...collection.unavailableRecipeIds];
}
