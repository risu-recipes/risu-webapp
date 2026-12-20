import type { RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import { request } from "./client";

/** The home list in one request: the viewer's own, household and saved recipes (gone saved ones as stubs) */
export function listLibrary(): Promise<{ recipes: RecipeSummary[]; stubs: RecipeStub[] }> {
  return request("/library");
}
