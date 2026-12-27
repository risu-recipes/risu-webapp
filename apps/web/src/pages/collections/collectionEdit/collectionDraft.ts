import type { Collection, CollectionVisibility } from "@risu/shared/collection";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { CollectionPatch } from "@/api/collections";

/** Nothing is saved before Save */
export interface CollectionDraft {
  name: string;
  description: string;
  visibility: CollectionVisibility;
  recipes: RecipeSummary[];
  /** Entries the owner cannot open anymore: they can only be taken out */
  unavailableRecipeIds: string[];
}

export const draftOf = ({ name, description, visibility, recipes, unavailableRecipeIds }: Collection): CollectionDraft => ({ name, description, visibility, recipes, unavailableRecipeIds });

/** Every entry in its order, the ones that cannot be opened last */
export const entryIdsOf = ({ recipes, unavailableRecipeIds }: Pick<CollectionDraft, "recipes" | "unavailableRecipeIds">): string[] => [...recipes.map((recipe) => recipe.id), ...unavailableRecipeIds];

function recipesPatch(saved: Collection, draft: CollectionDraft): CollectionPatch["recipes"] {
  const [before, after] = [entryIdsOf(saved), entryIdsOf(draft)];
  const add = after.filter((id) => !before.includes(id));
  const remove = before.filter((id) => !after.includes(id));
  // The order when none was chosen: what stays, then what was added. Unavailable entries do not count, as they are
  // always listed last here.
  const order = draft.recipes.map((recipe) => recipe.id);
  const withoutOrder = [...saved.recipes.map((recipe) => recipe.id).filter((id) => order.includes(id)), ...add];
  const hasNewOrder = withoutOrder.some((id, index) => id !== order[index]);
  if (add.length === 0 && remove.length === 0 && !hasNewOrder) return undefined;
  return { ...(add.length > 0 && { add }), ...(remove.length > 0 && { remove }), ...(hasNewOrder && { order }) };
}

/** Only what differs from the saved collection */
export function patchOf(saved: Collection, draft: CollectionDraft): CollectionPatch {
  const name = draft.name.trim();
  const description = draft.description.trim();
  const recipes = recipesPatch(saved, draft);
  return {
    ...(name !== saved.name && { name }),
    ...(description !== saved.description && { description }),
    ...(draft.visibility !== saved.visibility && { visibility: draft.visibility }),
    ...(recipes && { recipes }),
  };
}
