import type { Recipe, RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import { listAllDiscover } from "@/api/discover";
import { listLibrary } from "@/api/library";
import { summaryOf } from "./library";

export const NO_STUBS: RecipeStub[] = [];

interface Library {
  recipes: RecipeSummary[];
  stubs: RecipeStub[];
}

/** Whose list it is: `membership` counts how often the viewer changed the household since the app opened */
interface Viewer {
  userId?: string;
  membership: number;
}

/** Shown at once while reloading (`useLibrary`); `useRecipe` puts recipes read elsewhere into it */
let remembered: { viewer: Viewer; body: string; library: Library } | null = null;

export function rememberedLibrary({ userId, membership }: Viewer): Library | undefined {
  if (!remembered) return undefined;
  const { viewer, library } = remembered;
  return viewer.userId === userId && viewer.membership === membership ? library : undefined;
}

export function forgetLibrary() {
  remembered = null;
}

function remember(viewer: Viewer, library: Library, body = JSON.stringify(library)) {
  // An empty list is not worth showing early: "No recipes yet" would be wrong right after the first one was added
  const isEmpty = library.recipes.length === 0 && library.stubs.length === 0;
  remembered = isEmpty ? null : { viewer, body, library };
}

export async function loadLibrary(viewer: Viewer): Promise<Library> {
  const library = viewer.userId ? await listLibrary() : { recipes: await listAllDiscover(), stubs: NO_STUBS };
  // Keep the object on screen if nothing changed, so no card is redrawn
  const body = JSON.stringify(library);
  const known = rememberedLibrary(viewer);
  if (known && remembered?.body === body) return known;
  remember(viewer, library, body);
  return library;
}

/** A recipe the list lacks is added only if it is the viewer's own */
export function rememberRecipe(recipe: Recipe, userId?: string) {
  if (!remembered || remembered.viewer.userId !== userId) return;
  const { recipes, stubs } = remembered.library;
  const entry = summaryOf(recipe);
  const known = recipes.find(({ id }) => id === entry.id);
  if (known ? JSON.stringify(known) === JSON.stringify(entry) : entry.owner.id !== userId) return;
  remember(remembered.viewer, { recipes: known ? recipes.map((one) => (one === known ? entry : one)) : [entry, ...recipes], stubs });
}
