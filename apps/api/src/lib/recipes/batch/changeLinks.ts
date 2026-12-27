import type { BatchLink, BatchLinks, BatchLinksResult } from "@risu/shared/recipeBatch";

/** `id` is the label's or category's */
interface LinkStore {
  holding: (id: string, recipeIds: string[]) => string[];
  add: (id: string, recipeIds: string[]) => void;
  remove: (id: string, recipeIds: string[]) => void;
}

const changed = (links: BatchLink[]) => links.filter((link) => link.recipeIds.length > 0);

/** Returns only what actually changed; its opposite is the undo */
export function changeLinks(store: LinkStore, changes: BatchLinks): BatchLinksResult {
  const removed = changes.remove.map(({ id, recipeIds }) => {
    const link = { id, recipeIds: store.holding(id, recipeIds) };
    store.remove(id, link.recipeIds);
    return link;
  });
  const added = changes.add.map(({ id, recipeIds }) => {
    const had = new Set(store.holding(id, recipeIds));
    const link = { id, recipeIds: recipeIds.filter((recipeId) => !had.has(recipeId)) };
    if (link.recipeIds.length > 0) {
      store.add(id, link.recipeIds);
    }
    return link;
  });
  return { added: changed(added), removed: changed(removed) };
}

export function idsIn(...lists: { recipeIds: string[] }[][]): string[] {
  return [...new Set(lists.flat().flatMap((change) => change.recipeIds))];
}
