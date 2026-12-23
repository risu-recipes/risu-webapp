import type { ImportProgress, ImportRunInput, ImportSummary } from "@risu/shared/import";
import type { ServiceCtx } from "../../context";
import type { AuthUser } from "../auth/types";
import type { BundleRecipe, ImportBundle, PictureSource } from "./bundle";
import { categoryInputSchema } from "@risu/shared/category";
import { createCollectionSchema, maxCollectionRecipes } from "@risu/shared/collection";
import { labelInputSchema } from "@risu/shared/label";
import { recipeInputSchema } from "@risu/shared/recipe";
import { labelIconIds, tintIds } from "@risu/shared/visuals";
import { eq, max } from "drizzle-orm";
import { collectionRecipes, collections, cookedEvents, recipes } from "../../db/schema";
import { createCategory, listCategories } from "../categories/categories";
import { saveCollectionCover } from "../collections/collectionPictures";
import { publishChanged } from "../collections/collections";
import { processImage } from "../images/processImage";
import { readSettings } from "../instance/settings";
import { createLabel, listLabels } from "../labels/labels";
import { publishRecipeChanged } from "../recipes/recipeEvents";
import { setUserRecipeLabels } from "../recipes/recipeLinks";
import { insertImportedRecipe } from "../recipes/recipes";
import { pictureCount } from "./bundle";
import { writePlanning } from "./writePlanning";

/** Titles compare without case and outer spaces: "Pancakes " is a duplicate of "pancakes" */
export const titleKey = (title: string) => title.trim().toLowerCase();

/** The user's own recipes by title, for the duplicate check */
export function ownTitles(ctx: Pick<ServiceCtx, "db">, userId: string): Map<string, string> {
  const rows = ctx.db.select({ id: recipes.id, title: recipes.title }).from(recipes).where(eq(recipes.ownerId, userId)).all();
  return new Map(rows.map((row) => [titleKey(row.title), row.id]));
}

export function emptySummary(): ImportSummary {
  return {
    imported: { recipes: 0, pictures: 0, collections: 0, cooked: 0, ratings: 0, labels: 0, newCategories: 0, planEntries: 0, shoppingItems: 0 },
    skipped: { duplicates: [], recipes: 0, pictures: 0, categories: 0, labels: 0, savedRecipes: 0, savedCollections: 0, otherEntries: 0 },
  };
}

/**
 * Ids of this server for names of the file, matched without case. A name the server lacks is created when `create`
 * makes it (only admins may), else it is counted in `missing`.
 */
function resolveNames(existing: { id: string; name: string }[], wanted: Iterable<string>, create: ((name: string) => string | null) | null) {
  const ids = new Map(existing.map((entry) => [entry.name.trim().toLowerCase(), entry.id]));
  let created = 0;
  let missing = 0;
  for (const name of wanted) {
    const key = name.trim().toLowerCase();
    if (ids.has(key)) {
      continue;
    }
    const id = create?.(name) ?? null;
    if (id) {
      ids.set(key, id);
      created++;
    } else {
      // Remembered as unknown, so a second recipe with the name is not counted again
      ids.set(key, "");
      missing++;
    }
  }
  return { idOf: (name: string) => ids.get(name.trim().toLowerCase()) || undefined, created, missing };
}

async function savePicture(read: PictureSource, maxBytes: number, save: (bytes: Uint8Array) => Promise<void>): Promise<boolean> {
  try {
    const bytes = await read();
    if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
      return false;
    }
    await save(bytes);
    return true;
  } catch {
    return false;
  }
}

/** The cover (and its thumbnail) and the step pictures, through the same processing as uploads; returns how many were saved */
async function savePictures(ctx: ServiceCtx, recipe: BundleRecipe, recipeId: string, maxBytes: number, progress: ImportProgress): Promise<number> {
  let saved = 0;
  const pictures: [PictureSource, (bytes: Uint8Array) => Promise<void>][] = [];
  if (recipe.cover) {
    pictures.push([recipe.cover, async (bytes) => {
      const [cover, thumb] = await Promise.all([processImage(bytes, "cover"), processImage(bytes, "cover-thumb")]);
      await ctx.images.save({ kind: "cover", recipeId }, cover, "image/webp");
      await ctx.images.save({ kind: "cover-thumb", recipeId }, thumb, "image/webp");
    }]);
  }
  for (const [stepId, read] of Object.entries(recipe.stepPictures)) {
    pictures.push([read, async (bytes) => {
      await ctx.images.save({ kind: "step", recipeId, stepId }, await processImage(bytes, "step"), "image/webp");
    }]);
  }
  for (const [read, save] of pictures) {
    if (await savePicture(read, maxBytes, save)) {
      saved++;
    }
    progress.pictures.done++;
  }
  return saved;
}

/**
 * The collections of the file, private. One with the name of a collection the user already has (an earlier import of
 * the same file, or their own) is not made a second time: its recipes are added to that one instead, at the end, and
 * its picture is left alone. Only collections made new count as imported, and only they get the file's cover picture.
 */
async function writeCollections(ctx: ServiceCtx, userId: string, bundle: ImportBundle, keyToId: Map<string, string>, summary: ImportSummary, maxPictureBytes: number, progress: ImportProgress): Promise<void> {
  const owned = new Map(ctx.db.select({ id: collections.id, name: collections.name }).from(collections).where(eq(collections.ownerId, userId)).all().map((row) => [titleKey(row.name), row.id]));
  for (const collection of bundle.collections) {
    const input = createCollectionSchema.safeParse({ name: collection.name, description: collection.description, visibility: "private" });
    if (!input.success) {
      progress.pictures.done += collection.cover ? 1 : 0;
      continue;
    }
    const recipeIds = [...new Set(collection.recipeKeys.flatMap((key) => (keyToId.has(key) ? [keyToId.get(key)!] : [])))];
    const existingId = owned.get(titleKey(input.data.name));
    if (existingId) {
      const row = ctx.db.transaction((tx) => {
        const present = new Set(tx.select({ recipeId: collectionRecipes.recipeId }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, existingId)).all().map((entry) => entry.recipeId));
        const added = recipeIds.filter((recipeId) => !present.has(recipeId)).slice(0, Math.max(0, maxCollectionRecipes - present.size));
        if (added.length === 0) {
          return null;
        }
        const last = tx.select({ last: max(collectionRecipes.position) }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, existingId)).get()?.last ?? -1;
        tx.insert(collectionRecipes).values(added.map((recipeId, index) => ({ collectionId: existingId, recipeId, position: last + 1 + index }))).run();
        return tx.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, existingId)).returning().get();
      });
      if (row) {
        publishChanged(ctx, row);
      }
      progress.pictures.done += collection.cover ? 1 : 0;
      continue;
    }
    const kept = recipeIds.slice(0, maxCollectionRecipes);
    const row = ctx.db.transaction((tx) => {
      const created = tx.insert(collections).values({ ownerId: userId, ...input.data }).returning().get();
      if (kept.length > 0) {
        tx.insert(collectionRecipes).values(kept.map((recipeId, position) => ({ collectionId: created.id, recipeId, position }))).run();
      }
      return created;
    });
    owned.set(titleKey(row.name), row.id);
    if (collection.cover) {
      const saved = await savePicture(collection.cover, maxPictureBytes, (bytes) => saveCollectionCover(ctx, row.id, bytes));
      summary.imported.pictures += saved ? 1 : 0;
      summary.skipped.pictures += saved ? 0 : 1;
      progress.pictures.done++;
    }
    publishChanged(ctx, row);
    summary.imported.collections++;
  }
}

/**
 * Saves what the file holds for the user, after the choices of the preview: recipes (always private, with their
 * pictures, categories and labels), and on request collections (private), cooking history and stars, and the
 * personal meal plan and shopping list (replaced). Updates `progress` as it goes and returns what it did and left out.
 */
export async function writeBundle(ctx: ServiceCtx, user: AuthUser, bundle: ImportBundle, options: ImportRunInput, progress: ImportProgress, maxPictureBytes: number): Promise<ImportSummary> {
  const summary = emptySummary();
  const isAdmin = user.role === "admin";
  const own = ownTitles(ctx, user.id);
  const keyToId = new Map<string, string>();
  const toImport: BundleRecipe[] = [];
  for (const recipe of bundle.recipes) {
    const existing = own.get(titleKey(recipe.fields.title));
    if (existing && options.duplicates === "skip") {
      summary.skipped.duplicates.push(recipe.fields.title);
      // A collection of the file still gets the recipe the user already has
      keyToId.set(recipe.key, existing);
    } else {
      toImport.push(recipe);
    }
  }
  progress.recipes = { done: 0, total: toImport.length };
  const collectionCovers = options.collections ? bundle.collections.filter((collection) => collection.cover).length : 0;
  progress.pictures = { done: 0, total: toImport.reduce((sum, recipe) => sum + pictureCount(recipe), 0) + collectionCovers };

  const ruleCategories = options.planning ? (bundle.mealPlan?.rules.flatMap((rule) => rule.categoryNames) ?? []) : [];
  const categories = resolveNames(listCategories(ctx.db), [...toImport.flatMap((recipe) => recipe.categories), ...ruleCategories], isAdmin
    ? (name) => {
        const input = categoryInputSchema.safeParse({ name });
        return input.success ? createCategory(ctx, input.data).id : null;
      }
    : null);
  const tags = resolveNames(listCategories(ctx.db), [], null);
  const ruleLabels = options.planning ? (bundle.mealPlan?.rules.flatMap((rule) => (rule.labelText ? [rule.labelText] : [])) ?? []) : [];
  const labels = resolveNames(listLabels(ctx.db).map((label) => ({ id: label.id, name: label.text })), [...toImport.flatMap((recipe) => recipe.labels), ...ruleLabels], isAdmin
    ? (text) => {
        const input = labelInputSchema.safeParse({ text, color: tintIds[0], icon: labelIconIds[0] });
        return input.success ? createLabel(ctx, input.data).id : null;
      }
    : null);
  summary.imported.newCategories = categories.created;
  summary.skipped.categories = categories.missing;
  summary.skipped.labels = labels.missing;

  const fallbackLanguage = (user.locale as string | null | undefined) || readSettings(ctx).defaultLanguage;
  const newKeys = new Set<string>();
  const usedLabels = new Set<string>();
  // Recipes without a date of their own keep the order of the file, a millisecond apart
  const start = Date.now() - toImport.length;
  for (const [index, recipe] of toImport.entries()) {
    const categoryIds = [...new Set([...recipe.categories.map(categories.idOf), ...recipe.tags.map(tags.idOf)].filter((id): id is string => Boolean(id)))].slice(0, 20);
    const input = recipeInputSchema.safeParse({ ...recipe.fields, language: recipe.fields.language ?? fallbackLanguage, visibility: "private", rating: options.history ? recipe.rating : null, categoryIds });
    if (!input.success) {
      summary.skipped.recipes++;
      progress.recipes.done++;
      progress.pictures.done += pictureCount(recipe);
      continue;
    }
    const row = insertImportedRecipe(ctx, user.id, input.data, recipe.createdAt ?? new Date(start + index));
    keyToId.set(recipe.key, row.id);
    newKeys.add(recipe.key);
    const labelIds = [...new Set(recipe.labels.map(labels.idOf).filter((id): id is string => Boolean(id)))];
    if (labelIds.length > 0) {
      setUserRecipeLabels(ctx.db, user.id, row.id, labelIds);
      labelIds.forEach((id) => usedLabels.add(id));
    }
    if (options.history && recipe.rating !== null) {
      summary.imported.ratings++;
    }
    const pictures = await savePictures(ctx, recipe, row.id, maxPictureBytes, progress);
    summary.imported.pictures += pictures;
    summary.skipped.pictures += pictureCount(recipe) - pictures;
    publishRecipeChanged(ctx, row, [row.visibility]);
    summary.imported.recipes++;
    progress.recipes.done++;
  }
  summary.imported.labels = usedLabels.size;
  summary.skipped.recipes += bundle.warnings.recipe_unreadable ?? 0;
  summary.skipped.pictures += (bundle.warnings.picture_unreadable ?? 0) + (bundle.warnings.pictures_not_included ?? 0);
  summary.skipped.savedRecipes = bundle.references.savedRecipes;
  summary.skipped.savedCollections = bundle.references.savedCollections;
  summary.skipped.otherEntries = bundle.references.otherEntries;

  if (options.collections) {
    await writeCollections(ctx, user.id, bundle, keyToId, summary, maxPictureBytes, progress);
  }

  if (options.history) {
    // Only for recipes this import created: history on a recipe the user already had would count twice on a second import
    const events = bundle.cooked.filter((event) => newKeys.has(event.recipeKey)).map((event) => ({ userId: user.id, recipeId: keyToId.get(event.recipeKey)!, cookedAt: event.cookedAt }));
    for (let offset = 0; offset < events.length; offset += 500) {
      ctx.db.insert(cookedEvents).values(events.slice(offset, offset + 500)).run();
    }
    summary.imported.cooked = events.length;
  }

  if (options.planning && (bundle.mealPlan || bundle.shoppingList)) {
    const written = writePlanning(ctx, user.id, bundle, { recipeIdOf: (key) => keyToId.get(key), categoryIdOf: categories.idOf, labelIdOf: labels.idOf });
    summary.imported.planEntries = written.planEntries;
    summary.imported.shoppingItems = written.shoppingItems;
  }
  return summary;
}
