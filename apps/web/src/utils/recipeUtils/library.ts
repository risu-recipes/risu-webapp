import type { RecipeStub, RecipeSummary } from "@risu/shared/recipe";

export type LibraryEntry = RecipeSummary | RecipeStub;

/** A saved recipe that is gone or no longer public */
export function isStub(entry: LibraryEntry): entry is RecipeStub {
  return "available" in entry && entry.available === false;
}

/**
 * Real recipes and stubs apart, each recipe once (a household recipe can come from two lists). A saved
 * recipe that is no longer public but still readable, through the household, shows as the recipe, not as a stub.
 */
export function splitLibrary(entries: LibraryEntry[]): { recipes: RecipeSummary[]; stubs: RecipeStub[] } {
  const recipes = new Map<string, RecipeSummary>();
  const stubs: RecipeStub[] = [];
  for (const entry of entries) {
    if (isStub(entry)) {
      stubs.push(entry);
    } else {
      recipes.set(entry.id, entry);
    }
  }
  return { recipes: [...recipes.values()], stubs: stubs.filter((stub) => !recipes.has(stub.id)) };
}

/** The stars a card or list shows: the owner's own rating on own recipes, the community average on others' */
export function shownRating(
  recipe: Pick<RecipeSummary, "owner" | "rating" | "community">,
  viewerId: string | undefined
): number | null {
  return recipe.owner.id === viewerId ? recipe.rating : recipe.community.average;
}
