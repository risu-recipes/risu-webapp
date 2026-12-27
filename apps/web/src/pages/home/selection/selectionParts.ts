import type { RecipeOverview } from "@/models/recipe";

export interface SelectionParts {
  all: RecipeOverview[];
  /** The viewer's own, which only they can sort into categories, share and delete */
  own: RecipeOverview[];
  saved: RecipeOverview[];
  household: RecipeOverview[];
  /** The ones the viewer can put labels on; the server has the same rule (`canLabel`) */
  labelable: RecipeOverview[];
}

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
