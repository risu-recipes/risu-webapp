import type { PeerRecipe, PeerRecipeEntry } from "@risu/shared/peer";
import type { DbConfigCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { createHash } from "node:crypto";
import { maxPeerRecipes } from "@risu/shared/peer";
import { recipeLimits } from "@risu/shared/recipe";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { categories, recipeCategories, recipes } from "../../db/schema";
import { communityFor } from "../recipes/ratings";
import { publicWhere } from "../recipes/readerScopes";
import { imageInfoFor } from "../recipes/recipeImages";
import { ownersById, toOwner } from "../users/owners";

/** What this server tells the others about its own recipes: only the public ones, and nothing about who sees or saved them */

const batchSize = 500;
/** Enough for the search of the others, and it keeps an entry below what they take */
const maxIngredientChars = 20_000;

function ingredientNames(row: RecipeRow): string[] {
  let chars = 0;
  return row.ingredientCategories
    .flatMap((group) => group.ingredients.map((ingredient) => ingredient.name))
    .filter((name) => (chars += name.length) <= maxIngredientChars);
}

function categoryNamesFor({ db }: DbConfigCtx, recipeIds: string[]): Map<string, string[]> {
  const names = new Map<string, string[]>(recipeIds.map((id) => [id, []]));
  const rows = db
    .select({ recipeId: recipeCategories.recipeId, name: categories.name })
    .from(recipeCategories)
    .innerJoin(categories, eq(categories.id, recipeCategories.categoryId))
    .where(inArray(recipeCategories.recipeId, recipeIds))
    .orderBy(asc(categories.name))
    .all();
  for (const row of rows) {
    names.get(row.recipeId)!.push(row.name);
  }
  return names;
}

/** The fields the list and the whole recipe have in common */
function sharedFields(ctx: DbConfigCtx, rows: RecipeRow[]) {
  const ids = rows.map((row) => row.id);
  const images = imageInfoFor(ctx.db, ids);
  const names = categoryNamesFor(ctx, ids);
  const stars = communityFor(ctx.db, null, rows);
  const owners = ownersById(ctx.db, rows.map((row) => row.ownerId));
  return rows.map((row) => {
    const { hasCover, coverPosition, imageVersion, stepPictureIds } = images.get(row.id)!;
    const { average, count } = stars.get(row.id)!;
    const fields = {
      id: row.id,
      title: row.title,
      description: row.description,
      language: row.language,
      difficulty: row.difficulty,
      prepTime: row.prepTime,
      cookingTime: row.cookingTime,
      ownerName: toOwner(owners.get(row.ownerId)!).displayName,
      categories: names.get(row.id)!.slice(0, recipeLimits.categories),
      stars: { average, count },
      hasCover,
      coverPosition,
      imageVersion,
      createdAt: row.createdAt.toISOString(),
    };
    return { row, fields, stepPictureIds };
  });
}

function toEntry({ row, fields }: ReturnType<typeof sharedFields>[number]): PeerRecipeEntry {
  const entry = {
    ...fields,
    ingredients: ingredientNames(row),
    // Only of a recipe of another server: a copy of one from here is a recipe like any other, as in our own Discover
    copyOf: row.basedOnPeerKey && row.basedOnRecipeId ? { key: row.basedOnPeerKey, recipeId: row.basedOnRecipeId } : null,
  };
  // Of everything in the entry, so nothing that changes it (stars, a name, a renamed category) can be forgotten
  return { ...entry, version: createHash("sha256").update(JSON.stringify(entry)).digest("base64url").slice(0, 22) };
}

/** The list entries of every public recipe, by id; the newest ones when there are more than others list */
export function ownEntries(ctx: DbConfigCtx): Map<string, PeerRecipeEntry> {
  const entries = new Map<string, PeerRecipeEntry>();
  const ids = ctx.db.select({ id: recipes.id }).from(recipes).where(publicWhere(ctx.db)).orderBy(desc(recipes.createdAt), asc(recipes.id)).limit(maxPeerRecipes).all().map((row) => row.id);
  for (let start = 0; start < ids.length; start += batchSize) {
    const rows = ctx.db.select().from(recipes).where(inArray(recipes.id, ids.slice(start, start + batchSize))).all();
    for (const shared of sharedFields(ctx, rows)) {
      entries.set(shared.row.id, toEntry(shared));
    }
  }
  return entries;
}

/** For one other server: a copy names its original only to servers that share a community with the one it is on */
export function entryFor(entry: PeerRecipeEntry, known: Set<string>): PeerRecipeEntry {
  // Another version, so the entry is read again once they do share one
  return entry.copyOf && !known.has(entry.copyOf.key) ? { ...entry, version: `${entry.version}-`, copyOf: null } : entry;
}

const publicRow = (ctx: DbConfigCtx, id: string): RecipeRow | undefined => ctx.db.select().from(recipes).where(and(eq(recipes.id, id), publicWhere(ctx.db))).get();

export const isPublicHere = (ctx: DbConfigCtx, id: string): boolean => publicRow(ctx, id) !== undefined;

/** The whole recipe; null when it is not public (any more) */
export function ownPeerRecipe(ctx: DbConfigCtx, id: string): PeerRecipe | null {
  const row = publicRow(ctx, id);
  if (!row) {
    return null;
  }
  const [{ fields, stepPictureIds }] = sharedFields(ctx, [row]);
  return {
    ...fields,
    amountsTo: row.amountsTo,
    ingredientCategories: row.ingredientCategories,
    stepCategories: row.stepCategories,
    note: row.note,
    sources: row.sources,
    stepPictureIds,
    updatedAt: row.updatedAt.toISOString(),
  };
}
