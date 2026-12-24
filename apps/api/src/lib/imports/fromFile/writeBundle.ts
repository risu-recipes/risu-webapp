import type { ImportSummary } from "@risu/shared/import";
import type { ImportRun } from "./importRun";
import { cookedEvents } from "../../../db/schema";
import { publishRecipesImported } from "../../recipes/recipeEvents";
import { pictureCount } from "./bundle";
import { emptySummary } from "./importRun";
import { matchNames } from "./matchNames";
import { writeCollections } from "./writeCollections";
import { writePlanning } from "./writePlanning";
import { chooseRecipes, writeRecipes } from "./writeRecipes";

/** Only for recipes this import created: history on a recipe the user already had would count twice on a second import */
function writeHistory({ ctx, user, bundle, summary }: ImportRun, newIds: Map<string, string>): void {
  const events = bundle.cooked.flatMap(({ recipeKey, cookedAt }) => (newIds.has(recipeKey) ? [{ userId: user.id, recipeId: newIds.get(recipeKey)!, cookedAt }] : []));
  for (let offset = 0; offset < events.length; offset += 500) {
    ctx.db.insert(cookedEvents).values(events.slice(offset, offset + 500)).run();
  }
  summary.imported.cooked = events.length;
}

/** What could not be read, and what belongs to other people */
function countLeftOut({ bundle: { warnings, references }, summary: { skipped } }: ImportRun): void {
  skipped.recipes += warnings.recipe_unreadable ?? 0;
  skipped.pictures += warnings.picture_unreadable ?? 0;
  skipped.savedRecipes = references.savedRecipes;
  skipped.savedCollections = references.savedCollections;
  skipped.otherEntries = references.otherEntries;
}

/**
 * Saves what the file holds for the user, after the choices of the preview: recipes (always private, with their
 * pictures, categories and labels), and on request collections (private), cooking history and stars, and the
 * personal meal plan and shopping list (replaced). Updates `progress` as it goes and returns what it did and left out.
 * Throws when `stopSignal` is aborted; what it saved until then stays.
 */
export async function writeBundle(input: Omit<ImportRun, "summary">): Promise<ImportSummary> {
  const run: ImportRun = { ...input, summary: emptySummary() };
  const { ctx, user, bundle, options, progress, summary } = run;
  /** The recipes of this server by their key in the file */
  const recipeIds = new Map<string, string>();
  const recipes = chooseRecipes(run, recipeIds);
  progress.recipes = { done: 0, total: recipes.length };
  const collectionCovers = options.collections ? bundle.collections.filter((collection) => collection.cover).length : 0;
  progress.pictures = { done: 0, total: recipes.reduce((sum, recipe) => sum + pictureCount(recipe), 0) + collectionCovers };

  try {
    const names = matchNames(run, recipes);
    const newIds = await writeRecipes(run, recipes, names);
    newIds.forEach((id, key) => recipeIds.set(key, id));
    countLeftOut(run);
    const recipeIdOf = (key: string) => recipeIds.get(key);
    if (options.collections) {
      await writeCollections(run, recipeIdOf);
    }
    if (options.history) {
      writeHistory(run, newIds);
    }
    if (options.planning) {
      writePlanning(run, { ...names, recipeIdOf });
    }
  } finally {
    // Also when it broke off halfway: what was saved until then stays
    publishRecipesImported(ctx, user.id);
  }
  return summary;
}
