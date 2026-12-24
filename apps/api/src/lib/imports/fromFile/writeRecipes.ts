import type { BundleRecipe } from "./bundle";
import type { ImportRun } from "./importRun";
import type { NameMatches } from "./matchNames";
import { recipeInputSchema, recipeLimits } from "@risu/shared/recipe";
import { readSettings } from "../../instance/settings";
import { createGiveWay } from "../../jobs/giveWay";
import { setUserRecipeLabels } from "../../recipes/recipeLinks";
import { saveRecipeCover, saveRecipeStepPicture } from "../../recipes/recipePictures";
import { insertImportedRecipe } from "../../recipes/recipes";
import { pictureCount } from "./bundle";
import { savePicture } from "./importRun";
import { ownTitles, titleKey } from "./ownTitles";

/**
 * The recipes of the file that are saved, after the choice about duplicates. For those the user already has, `recipeIds`
 * gets the recipe they have, so a collection of the file still gets it.
 */
export function chooseRecipes({ ctx, user, bundle, options, summary }: ImportRun, recipeIds: Map<string, string>): BundleRecipe[] {
  if (options.duplicates !== "skip") {
    return bundle.recipes;
  }
  const own = ownTitles(ctx, user.id);
  return bundle.recipes.filter((recipe) => {
    const existing = own.get(titleKey(recipe.fields.title));
    if (existing) {
      summary.skipped.duplicates.push(recipe.fields.title);
      recipeIds.set(recipe.key, existing);
    }
    return !existing;
  });
}

const known = (ids: (string | undefined)[]): string[] => [...new Set(ids.filter((id) => id !== undefined))];

/** The cover (and its thumbnail) and the step pictures, through the same processing as uploads */
async function savePictures(run: ImportRun, recipe: BundleRecipe, recipeId: string): Promise<void> {
  if (recipe.cover) {
    await savePicture(run, recipe.cover, (bytes) => saveRecipeCover(run.ctx, recipeId, bytes, recipe.coverPosition));
  }
  for (const [stepId, read] of Object.entries(recipe.stepPictures)) {
    await savePicture(run, read, (bytes) => saveRecipeStepPicture(run.ctx, recipeId, stepId, bytes));
  }
}

/** Saves the recipes, always private, with their pictures, categories and labels. Returns the new ids by the key of the file */
export async function writeRecipes(run: ImportRun, recipes: BundleRecipe[], names: NameMatches): Promise<Map<string, string>> {
  const { ctx, user, options, summary, progress } = run;
  const fallbackLanguage = (user.locale as string | null | undefined) || readSettings(ctx).defaultLanguage;
  const newIds = new Map<string, string>();
  const usedLabels = new Set<string>();
  // Recipes without a date of their own keep the order of the file, a millisecond apart
  const start = Date.now() - recipes.length;
  const giveWay = createGiveWay();
  for (const [index, recipe] of recipes.entries()) {
    await giveWay();
    // Only here, so a recipe is never left without its pictures
    run.stopSignal.throwIfAborted();
    const categoryIds = known([...recipe.categories.map(names.categoryIdOf), ...recipe.tags.map(names.tagIdOf)]).slice(0, recipeLimits.categories);
    const input = recipeInputSchema.safeParse({ ...recipe.fields, language: recipe.fields.language ?? fallbackLanguage, visibility: "private", rating: options.history ? recipe.rating : null, categoryIds });
    if (!input.success) {
      summary.skipped.recipes++;
      progress.recipes.done++;
      progress.pictures.done += pictureCount(recipe);
      continue;
    }
    const row = insertImportedRecipe(ctx, user.id, input.data, recipe.createdAt ?? new Date(start + index));
    newIds.set(recipe.key, row.id);
    const labelIds = known(recipe.labels.map(names.labelIdOf));
    setUserRecipeLabels(ctx.db, user.id, row.id, labelIds);
    labelIds.forEach((id) => usedLabels.add(id));
    await savePictures(run, recipe, row.id);
    summary.imported.recipes++;
    progress.recipes.done++;
    summary.imported.ratings += options.history && recipe.rating !== null ? 1 : 0;
  }
  summary.imported.labels = usedLabels.size;
  return newIds;
}
