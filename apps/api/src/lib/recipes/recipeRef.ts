/** One text for any recipe: the id of one stored here, "<server key>/<id>" for one from elsewhere (ids have no slash) */
export const refOf = (recipeId: string, peerKey: string | null = null): string => (peerKey ? `${peerKey}/${recipeId}` : recipeId);

export function splitRef(ref: string): { peerKey: string | null; recipeId: string } {
  const slash = ref.indexOf("/");
  return slash === -1 ? { peerKey: null, recipeId: ref } : { peerKey: ref.slice(0, slash), recipeId: ref.slice(slash + 1) };
}

export const isOutsideRef = (ref: string): boolean => ref.includes("/");

/** A copy of a recipe from elsewhere counts as the same recipe as its original */
export const originalRefOf = (recipe: { id: string; basedOnPeerKey: string | null; basedOnRecipeId: string | null }): string =>
  recipe.basedOnPeerKey && recipe.basedOnRecipeId ? refOf(recipe.basedOnRecipeId, recipe.basedOnPeerKey) : recipe.id;
