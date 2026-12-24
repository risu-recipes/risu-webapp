import type { RecipeOverview } from "../../../models/recipe";

/** Three rows of tiles: what a small phone shows without scrolling */
const inSight = 9;

interface PickedRecipes {
  /** Recipes that were picked and may be someone else's: before the library when they are not in it */
  seen: readonly RecipeOverview[];
  /** The ids picked when the picker opened: when one would be out of sight they come first. Later picks stay where they are */
  first: readonly string[];
}

/** The recipes to pick from whose title or description has the text, each once */
export function recipesToPick(library: readonly RecipeOverview[], { seen, first }: PickedRecipes, search: string): RecipeOverview[] {
  const known = new Set(library.map((recipe) => recipe.id));
  const all = [...seen.filter((recipe) => !known.has(recipe.id)), ...library];
  const isFirst = (recipe: RecipeOverview) => first.includes(recipe.id);
  const ordered = all.slice(inSight).some(isFirst) ? [...all.filter(isFirst), ...all.filter((recipe) => !isFirst(recipe))] : all;
  const text = search.trim().toLowerCase();
  return ordered.filter((recipe) => recipe.title.toLowerCase().includes(text) || recipe.description.toLowerCase().includes(text));
}
