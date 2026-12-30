import type { FoundRecipe } from "./foundRecipe";
import { maxSourceRecipes } from "@risu/shared/sourceFormat";
import { maxEntryChars } from "../communities/peerRecipes";

const maxRecipeChars = 256 * 1024;
/** Per source; also limits the memory, as all recipes are read before any is stored */
const maxCharsPerSource = 64 * 1024 * 1024;

/** One recipe per id, without those over the limits */
export function createRecipeCollector() {
  const found = new Map<string, FoundRecipe>();
  let total = 0;
  return {
    isFull: (): boolean => found.size >= maxSourceRecipes,

    add(recipe: FoundRecipe | undefined): void {
      if (!recipe || found.size >= maxSourceRecipes || found.has(recipe.entry.id)) return;
      const { entry, ...stored } = recipe;
      const chars = JSON.stringify(stored).length;
      if (JSON.stringify(entry).length > maxEntryChars || chars > maxRecipeChars || total + chars > maxCharsPerSource) return;
      total += chars;
      found.set(entry.id, recipe);
    },

    recipes: (): FoundRecipe[] => [...found.values()],
  };
}
