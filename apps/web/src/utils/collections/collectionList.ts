import type { Collection, CollectionListItem, CollectionStub } from "@risu/shared/collection";
import type { MoveDirection } from "../listOps";
import { moveId, moveIdTo } from "../listOps";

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

export function countSaved(items: CollectionListItem[], viewerId: string | undefined): number {
  return items.filter((item) => isSavedItem(item, viewerId)).length;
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
