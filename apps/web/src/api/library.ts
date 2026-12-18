import type { Page } from "@risu/shared/admin";
import type { RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import { maxRecipePageSize } from "@risu/shared/recipe";
import { splitLibrary } from "../utils/recipeUtils/library";
import { request } from "./client";
import { listAllRecipes } from "./recipes";

type LibraryEntry = RecipeSummary | RecipeStub;

async function listAllEntries(): Promise<LibraryEntry[]> {
  const entries: LibraryEntry[] = [];
  for (let page = 1; ; page++) {
    const result = await request<Page<LibraryEntry>>("/recipes", { query: { scope: "all", page, pageSize: maxRecipePageSize } });
    entries.push(...result.items);
    if (page * result.pageSize >= result.total) {
      return entries;
    }
  }
}

/** The recipes of the home list: the viewer's own and saved ones (gone ones as stubs), plus their household's */
export async function listLibrary(): Promise<{ recipes: RecipeSummary[]; stubs: RecipeStub[] }> {
  const [entries, household] = await Promise.all([listAllEntries(), listAllRecipes(["household"])]);
  return splitLibrary([...entries, ...household]);
}
