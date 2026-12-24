import type { Category } from "@risu/shared/category";
import { readRecipes } from "@/api/recipeBatch";
import { saveBlob } from "@/utils/download/saveBlob";
import { recipeFileName } from "@/utils/recipeUtils/exportImportUtils";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

/** Saves one file: a single recipe like the export of its own page, several as a list of the same */
export async function exportRecipes(recipeIds: string[], categories: Category[]): Promise<void> {
  const recipes = (await readRecipes(recipeIds)).map(withCategories(categories));
  const [first] = recipes;
  if (!first) return;
  const isSingle = recipes.length === 1;
  const json = JSON.stringify(isSingle ? first : recipes, null, 2);
  saveBlob(new Blob([json], { type: "application/json" }), `${isSingle ? recipeFileName(first.title) : "recipes"}.json`);
}
