import type { ImportSummary } from "@risu/shared/import";
import type { ServiceCtx } from "../../../context";
import type { BundleCookedElsewhere } from "./bundle";
import type { ImportRun } from "./importRun";
import { eq } from "drizzle-orm";
import { chunksOf } from "../../../db/chunksOf";
import { cookedElsewhere, cookedEvents } from "../../../db/schema";
import { publishRecipesImported } from "../../recipes/recipeEvents";
import { refOf } from "../../recipes/recipeRef";
import { pictureCount } from "./bundle";
import { emptySummary } from "./importRun";
import { matchNames } from "./matchNames";
import { writeCollections } from "./writeCollections";
import { writePlanning } from "./writePlanning";
import { chooseRecipes, writeRecipes } from "./writeRecipes";

/** Only new recipes, or a second import would double history */
function writeHistory({ ctx, user, bundle, summary }: ImportRun, newIds: Map<string, string>): void {
  const events = bundle.cooked.flatMap(({ recipeKey, cookedAt }) => (newIds.has(recipeKey) ? [{ userId: user.id, recipeId: newIds.get(recipeKey)!, cookedAt }] : []));
  for (let offset = 0; offset < events.length; offset += 500) {
    ctx.db.insert(cookedEvents).values(events.slice(offset, offset + 500)).run();
  }
  summary.imported.cooked = events.length + writeCookedElsewhere(ctx, user.id, bundle.cookedElsewhere);
}

/** Only what is not there yet, or a second import would double it. Returns how many */
function writeCookedElsewhere(ctx: ServiceCtx, userId: string, entries: BundleCookedElsewhere[]): number {
  const keyOf = (entry: Pick<BundleCookedElsewhere, "peerKey" | "recipeId" | "cookedAt">) => `${refOf(entry.recipeId, entry.peerKey)} ${entry.cookedAt.getTime()}`;
  const seen = new Set(ctx.db.select().from(cookedElsewhere).where(eq(cookedElsewhere.userId, userId)).all().map(keyOf));
  const added = entries.filter((entry) => !seen.has(keyOf(entry)) && seen.add(keyOf(entry)));
  for (const batch of chunksOf(added, 500)) {
    ctx.db.insert(cookedElsewhere).values(batch.map((entry) => ({ ...entry, userId }))).run();
  }
  return added.length;
}

function countLeftOut({ bundle: { warnings, references }, summary: { skipped } }: ImportRun): void {
  skipped.recipes += warnings.recipe_unreadable ?? 0;
  skipped.pictures += warnings.picture_unreadable ?? 0;
  skipped.savedRecipes = references.savedRecipes;
  skipped.savedCollections = references.savedCollections;
  skipped.otherEntries = references.otherEntries;
}

/**
 * Recipes and collections are saved private; the plan and list replace the personal ones. On abort, saved data
 * stays
 */
export async function writeBundle(input: Omit<ImportRun, "summary">): Promise<ImportSummary> {
  const run: ImportRun = { ...input, summary: emptySummary() };
  const { ctx, user, bundle, options, progress, summary } = run;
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
