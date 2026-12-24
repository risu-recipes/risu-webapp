import type { RecipeOverview } from "@/models/recipe";

export interface SelectionParts {
  all: RecipeOverview[];
  /** The viewer's own, which only they can sort into categories, share and delete */
  own: RecipeOverview[];
  /** Other people's that the viewer saved */
  saved: RecipeOverview[];
  /** Other people's that are there for the household */
  household: RecipeOverview[];
  /** The ones the viewer can put labels on; the server has the same rule (`canLabel`) */
  labelable: RecipeOverview[];
}

/** What can be done with which of the selected recipes */
export function partsOf(selected: RecipeOverview[], viewerId: string | undefined): SelectionParts {
  const own = selected.filter((recipe) => recipe.owner.id === viewerId);
  const others = selected.filter((recipe) => recipe.owner.id !== viewerId);
  return {
    all: selected,
    own,
    saved: others.filter((recipe) => recipe.saved),
    household: others.filter((recipe) => !recipe.saved),
    labelable: selected.filter((recipe) => recipe.owner.id === viewerId || recipe.saved || recipe.visibility === "household"),
  };
}

export const idsOf = (recipes: RecipeOverview[]): string[] => recipes.map((recipe) => recipe.id);
