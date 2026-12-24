import type { BatchLink, BatchLinks, BatchLinksResult } from "@risu/shared/recipeBatch";

/** Where a link (a label, a category) of many recipes is kept; `id` is the label's or category's */
interface LinkStore {
  /** Which of the recipes have it */
  holding: (id: string, recipeIds: string[]) => string[];
  add: (id: string, recipeIds: string[]) => void;
  remove: (id: string, recipeIds: string[]) => void;
}

const changed = (links: BatchLink[]) => links.filter((link) => link.recipeIds.length > 0);

/** Takes off and puts on, and answers what was not so before: the exact opposite of it is the undo */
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

/** Every id the changes name, once */
export function idsIn(...lists: { recipeIds: string[] }[][]): string[] {
  return [...new Set(lists.flat().flatMap((change) => change.recipeIds))];
}
