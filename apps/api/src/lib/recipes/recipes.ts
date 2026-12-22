import type { Page } from "@risu/shared/page";
import type { Recipe, RecipeInput, RecipeListQuery, RecipeSummary } from "@risu/shared/recipe";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Catalog } from "../foods/catalog";
import type { Viewer } from "./permissions";
import type { RecipeImageInfo } from "./recipeImages";
import type { RecipeLinks } from "./recipeLinks";
import { userTopic } from "@risu/shared/live";
import { and, asc, count, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { cookedEvents, recipeCategories, recipeRatings, recipes, userRecipeLabels, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { notBannedNow } from "../auth/permissions";
import { getCatalog } from "../foods/catalog";
import { recipeFoodsForSave } from "../foods/recipeFoods";
import { recipeFoodFields } from "../foods/recipeNutrition";
import { memberIdsQuery } from "../households/memberIds";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { closeReportsOfRecipe } from "../reports/reports";
import { isSafeId } from "../storage/keys";
import { ownerColumns, toOwner } from "../users/owners";
import { emitRecipeEvent } from "../webhooks/events";
import { cookerIdsOf, lastCookedFor } from "./cooked";
import { assertCanEdit, assertCanLabel, householdIdOf, readerFor } from "./permissions";
import { communityFor } from "./ratings";
import { publishRecipeChanged } from "./recipeEvents";
import { imageInfoFor } from "./recipeImages";
import { assertCategoriesExist, assertLabelsExist, linksFor, setRecipeCategories, setUserRecipeLabels } from "./recipeLinks";
import { originsFor } from "./recipeOrigins";
import { readableRow } from "./recipeRows";
import { hasSaved, markSavedRecipesDeleted, refreshSavedTitle, savedIdsOf } from "./saved";
import { matchQueryOf, recipeSearch } from "./search";

type Owner = { id: string; name: string; username: string; displayName: string | null };

type Extras = RecipeImageInfo & RecipeLinks & Pick<Recipe, "lastCookedAt" | "saved" | "basedOn" | "community">;

/** Images, categories, the viewer's labels, saved flag and origin of the recipes, batched */
function extrasFor(ctx: ServiceCtx, viewer: Viewer, rows: RecipeRow[]): Map<string, Extras> {
  const { db } = ctx;
  const recipeIds = rows.map((row) => row.id);
  const images = imageInfoFor(db, recipeIds);
  const links = linksFor(db, viewer, recipeIds);
  const cooked = lastCookedFor(db, viewer, recipeIds);
  const saved = savedIdsOf(db, viewer?.id, recipeIds);
  const origins = originsFor(ctx, viewer, rows);
  const community = communityFor(db, viewer, rows);
  return new Map(recipeIds.map((id) => [id, { ...images.get(id)!, ...links.get(id)!, lastCookedAt: cooked.get(id) ?? null, saved: saved.has(id), basedOn: origins.get(id) ?? null, community: community.get(id)! }]));
}

/** `catalog` fills in the ingredients' foods and the nutrition; lists, which only show summaries, leave it out */
function toRecipe(row: RecipeRow, owner: Owner, viewer: Viewer, extras: Extras, catalog?: Catalog): Recipe {
  return {
    id: row.id,
    owner: toOwner(owner),
    title: row.title,
    description: row.description,
    language: row.language,
    visibility: row.visibility,
    difficulty: row.difficulty,
    // The owner's rating is theirs alone
    rating: viewer?.id === row.ownerId ? row.rating : null,
    prepTime: row.prepTime,
    cookingTime: row.cookingTime,
    totalTime: row.prepTime + row.cookingTime,
    amountsTo: row.amountsTo,
    ingredientCategories: row.ingredientCategories,
    stepCategories: row.stepCategories,
    note: row.note,
    sources: row.sources,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...extras,
    ...(catalog ? recipeFoodFields(catalog, row) : { ingredientFoods: {}, nutrition: null }),
  };
}

function toSummary(recipe: Recipe): RecipeSummary {
  const { ingredientCategories: _ingredients, stepCategories: _steps, note: _note, sources: _sources, ingredientFoods: _foods, nutrition: _nutrition, ...summary } = recipe;
  return summary;
}

function ownerOf(db: ServiceCtx["db"], ownerId: string): Owner {
  return db.select(ownerColumns).from(userTable).where(eq(userTable.id, ownerId)).get()!;
}

export function getRecipe(ctx: ServiceCtx, viewer: Viewer, id: string): Recipe {
  const row = readableRow(ctx, viewer, id);
  return toRecipe(row, ownerOf(ctx.db, row.ownerId), viewer, extrasFor(ctx, viewer, [row]).get(row.id)!, getCatalog(ctx));
}

const fullRecipeBatch = 500;

/** Every recipe the user owns in full, oldest first, as `getRecipe` gives them; the extras are read per batch, not per recipe */
export function getOwnRecipes(ctx: ServiceCtx, viewer: { id: string }): Recipe[] {
  const rows = ctx.db.select().from(recipes).where(eq(recipes.ownerId, viewer.id)).orderBy(asc(recipes.createdAt), asc(recipes.id)).all();
  const owner = ownerOf(ctx.db, viewer.id);
  const catalog = getCatalog(ctx);
  const result: Recipe[] = [];
  for (let start = 0; start < rows.length; start += fullRecipeBatch) {
    const batch = rows.slice(start, start + fullRecipeBatch);
    const extras = extrasFor(ctx, viewer, batch);
    result.push(...batch.map((row) => toRecipe(row, owner, viewer, extras.get(row.id)!, catalog)));
  }
  return result;
}

/** The full-text match a relevance sort ranks by; null for other sorts or without a search */
function relevanceMatchOf(query: RecipeListQuery): string | null {
  return query.sort === "relevance" ? matchQueryOf(query.q) : null;
}

function orderingFor(db: ServiceCtx["db"], viewer: Viewer, query: RecipeListQuery) {
  const title = asc(sql`lower(${recipes.title})`);
  switch (query.sort) {
    case "relevance":
      if (relevanceMatchOf(query)) {
        return [asc(sql`bm25(${recipeSearch})`), desc(recipes.createdAt), asc(recipes.id)];
      }
      return [desc(recipes.createdAt), asc(recipes.id)];
    case "newest":
      return [desc(recipes.createdAt), asc(recipes.id)];
    case "title":
      return [title, asc(recipes.id)];
    case "totalTime": {
      // No times at all means unknown, not quick: those recipes come last
      const total = sql`${recipes.prepTime} + ${recipes.cookingTime}`;
      return [asc(sql`${total} = 0`), asc(total), title, asc(recipes.id)];
    }
    case "rating": {
      // Only public recipes count their ratings; unrated ones (0) come last
      const ratings = (aggregate: SQL) => sql`coalesce((select ${aggregate} from ${recipeRatings} where ${recipeRatings.recipeId} = ${recipes.id} and ${recipes.visibility} = 'public'), 0)`;
      return [desc(ratings(sql`avg(${recipeRatings.stars})`)), desc(ratings(sql`count(*)`)), desc(recipes.createdAt), asc(recipes.id)];
    }
    case "notCookedRecently": {
      // Never cooked counts as 0, so it comes first; visitors have no history, so it is just by title
      const cookers = viewer ? cookerIdsOf(db, viewer.id) : [];
      if (cookers.length === 0) {
        return [title, asc(recipes.id)];
      }
      const last = sql`coalesce((select max(${cookedEvents.cookedAt}) from ${cookedEvents} where ${cookedEvents.recipeId} = ${recipes.id} and ${inArray(cookedEvents.userId, cookers)}), 0)`;
      return [asc(last), title, asc(recipes.id)];
    }
  }
}

/** The user ids of the viewer's household (the viewer included) as a subquery; null without a household */
export function householdMembersOf(db: ServiceCtx["db"], userId: string) {
  const household = householdIdOf(db, userId);
  return household ? memberIdsQuery(db, household) : null;
}

/**
 * `mine`: the viewer's own recipes. `household`: what the members of the viewer's household share (Household and Public).
 * `public`: every Public recipe; visitors only while the admin allows public content. Everything else needs an account.
 * (`all` is `listLibrary`.)
 * The public scope leaves out recipes of banned owners (but keeps the "deleted user" placeholder, which is banned so it cannot log in).
 * `filter.ownerId` narrows the scope to one owner's recipes (profile pages). `filter.withHousehold` adds the Household recipes of
 * the viewer's household to the public scope, and `filter.othersOnly` leaves out the viewer's own recipes (both for Discover).
 */
export function listRecipes(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, filter: { ownerId?: string; withHousehold?: boolean; othersOnly?: boolean } = {}): Page<RecipeSummary> {
  const { db } = ctx;
  const empty = { items: [], total: 0, page: query.page, pageSize: query.pageSize };
  let where: SQL | undefined;
  if (query.scope === "public") {
    if (!viewer && !readSettings(ctx).publicContent) {
      throw new CodedHttpException(401, "unauthorized", "Sign in first");
    }
    const activeOwners = db.select({ id: userTable.id }).from(userTable).where(or(notBannedNow(), eq(userTable.id, deletedUserId)));
    where = and(eq(recipes.visibility, "public"), inArray(recipes.ownerId, activeOwners));
    const household = filter.withHousehold && viewer ? householdMembersOf(db, viewer.id) : null;
    if (household) {
      where = or(where, and(eq(recipes.visibility, "household"), inArray(recipes.ownerId, household)));
    }
  } else if (!viewer) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  } else if (query.scope === "household") {
    const members = householdMembersOf(db, viewer.id);
    if (!members) {
      return empty;
    }
    where = and(inArray(recipes.ownerId, members), inArray(recipes.visibility, ["household", "public"]));
  } else {
    where = eq(recipes.ownerId, viewer.id);
  }
  if (filter.ownerId) {
    where = and(where, eq(recipes.ownerId, filter.ownerId));
  }
  if (filter.othersOnly && viewer) {
    where = and(where, ne(recipes.ownerId, viewer.id));
  }
  const narrowed = narrowByQuery(ctx, viewer, query, where);
  return narrowed ? pageOf(ctx, viewer, query, narrowed) : empty;
}

/** Adds the category and label filters of the query; null when nothing can match (labels need a viewer) */
export function narrowByQuery(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, where: SQL | undefined): SQL | undefined | null {
  const { db } = ctx;
  if (query.language) {
    where = and(where, eq(recipes.language, query.language));
  }
  const match = matchQueryOf(query.q);
  if (match) {
    const found = db.select({ id: recipeSearch.recipeId }).from(recipeSearch).where(sql`${recipeSearch} match ${match}`);
    where = and(where, inArray(recipes.id, found));
  }
  if (query.category) {
    const inCategory = db.select({ id: recipeCategories.recipeId }).from(recipeCategories).where(eq(recipeCategories.categoryId, query.category));
    where = and(where, inArray(recipes.id, inCategory));
  }
  if (query.label) {
    if (!viewer) {
      return null;
    }
    const labelled = db
      .select({ id: userRecipeLabels.recipeId })
      .from(userRecipeLabels)
      .where(and(eq(userRecipeLabels.userId, viewer.id), eq(userRecipeLabels.labelId, query.label)));
    where = and(where, inArray(recipes.id, labelled));
  }
  return where;
}

/** One page of the recipes matching `where`, sorted by the query */
export function pageOf(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, where: SQL | undefined): Page<RecipeSummary> {
  const { db } = ctx;
  const total = db.select({ value: count() }).from(recipes).where(where).get()?.value ?? 0;
  // Joining the index ranks every hit in one full-text scan; a bm25 lookup per row (or a joined subquery, which
  // SQLite flattens into the same thing) reruns the search for every match
  const match = relevanceMatchOf(query);
  const select = db
    .select({ recipe: recipes, owner: ownerColumns })
    .from(recipes)
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .$dynamic();
  const rows = (match ? select.innerJoin(recipeSearch, and(eq(recipeSearch.recipeId, recipes.id), sql`${recipeSearch} match ${match}`)) : select)
    .where(where)
    .orderBy(...orderingFor(db, viewer, query))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  const extras = extrasFor(ctx, viewer, rows.map((row) => row.recipe));
  return { items: rows.map((row) => toSummary(toRecipe(row.recipe, row.owner, viewer, extras.get(row.recipe.id)!))), total, page: query.page, pageSize: query.pageSize };
}

/** Summaries of the given recipes the viewer can read, by id (unreadable and unknown ids are left out) */
export function summariesFor(ctx: ServiceCtx, viewer: Viewer, ids: string[]): Map<string, RecipeSummary> {
  if (ids.length === 0) {
    return new Map();
  }
  const canRead = readerFor(ctx, viewer);
  const rows = ctx.db
    .select({ recipe: recipes, owner: ownerColumns })
    .from(recipes)
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .where(inArray(recipes.id, ids))
    .all()
    .filter((row) => canRead(row.recipe));
  const extras = extrasFor(ctx, viewer, rows.map((row) => row.recipe));
  return new Map(rows.map((row) => [row.recipe.id, toSummary(toRecipe(row.recipe, row.owner, viewer, extras.get(row.recipe.id)!))]));
}

function columnsOf(input: RecipeInput) {
  return {
    title: input.title,
    description: input.description,
    language: input.language,
    visibility: input.visibility,
    difficulty: input.difficulty,
    rating: input.rating,
    prepTime: input.prepTime,
    cookingTime: input.cookingTime,
    amountsTo: input.amountsTo,
    ingredientCategories: input.ingredientCategories,
    stepCategories: input.stepCategories,
    note: input.note,
    sources: input.sources,
  };
}

export function createRecipe(ctx: ServiceCtx, viewer: { id: string }, input: RecipeInput): Recipe {
  const now = new Date();
  assertCategoriesExist(ctx.db, input.categoryIds);
  const foods = recipeFoodsForSave(ctx, input);
  const row = ctx.db.transaction((tx) => {
    const created = tx
      .insert(recipes)
      .values({ id: crypto.randomUUID(), ownerId: viewer.id, ...columnsOf(foods.recipe), createdAt: now, updatedAt: now })
      .returning()
      .get();
    setRecipeCategories(tx, created.id, input.categoryIds);
    foods.write(tx, created.id);
    return created;
  });
  publishRecipeChanged(ctx, row, [row.visibility]);
  emitRecipeEvent(ctx, "recipe.created", row);
  return toRecipe(row, ownerOf(ctx.db, row.ownerId), viewer, extrasFor(ctx, viewer, [row]).get(row.id)!, foods.catalog);
}

/**
 * Saves a recipe of an import from a file for its new owner: like `createRecipe`, with the creation time of the file
 * and no webhook event (an import is not a recipe created by hand, and could send hundreds). Categories must exist.
 * The caller tells open devices with `publishRecipeChanged` once the pictures are in.
 */
export function insertImportedRecipe(ctx: ServiceCtx, ownerId: string, input: RecipeInput, createdAt: Date): RecipeRow {
  const foods = recipeFoodsForSave(ctx, input);
  const row = ctx.db.transaction((tx) => {
    const created = tx
      .insert(recipes)
      .values({ id: crypto.randomUUID(), ownerId, ...columnsOf(foods.recipe), createdAt, updatedAt: createdAt })
      .returning()
      .get();
    setRecipeCategories(tx, created.id, input.categoryIds);
    foods.write(tx, created.id);
    return created;
  });
  return row;
}

const stepIds = (row: Pick<RecipeRow, "stepCategories">) => row.stepCategories.flatMap((group) => group.steps.map((step) => step.id));

const recipeChanged = () => new CodedHttpException(409, "recipe_changed", "The recipe changed since you opened it; reload it and make your changes again");

/**
 * Replaces the whole recipe (PUT); the owner and creation time stay. With `baseUpdatedAt` (the `updatedAt` the
 * edit started from) a recipe that changed since is refused with 409 `recipe_changed`, so a stale editor cannot
 * undo newer changes (or drop the pictures of steps it never saw).
 */
export async function updateRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, input: RecipeInput, baseUpdatedAt?: string): Promise<Recipe> {
  const before = readableRow(ctx, viewer, id);
  assertCanEdit(viewer, before);
  if (baseUpdatedAt !== undefined && Date.parse(baseUpdatedAt) !== before.updatedAt.getTime()) {
    throw recipeChanged();
  }
  assertCategoriesExist(ctx.db, input.categoryIds);
  // Strictly later than before, so two saves within one millisecond still tell apart
  const updatedAt = new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1));
  const foods = recipeFoodsForSave(ctx, input);
  const row = ctx.db.transaction((tx) => {
    const updated = tx
      .update(recipes)
      .set({ ...columnsOf(foods.recipe), updatedAt })
      .where(and(eq(recipes.id, id), eq(recipes.updatedAt, before.updatedAt)))
      .returning()
      .get();
    if (!updated) {
      throw recipeChanged();
    }
    setRecipeCategories(tx, id, input.categoryIds);
    foods.write(tx, id);
    return updated;
  });
  refreshSavedTitle(ctx.db, id, row.title, row.visibility);
  // A step that is gone takes its picture with it; an id from before ids were checked cannot have one
  const kept = new Set(stepIds(row));
  for (const stepId of stepIds(before).filter((stepId) => !kept.has(stepId) && isSafeId(stepId))) {
    await ctx.images.remove({ kind: "step", recipeId: id, stepId });
  }
  publishRecipeChanged(ctx, row, [before.visibility, row.visibility]);
  emitRecipeEvent(ctx, "recipe.updated", row);
  return toRecipe(row, ownerOf(ctx.db, row.ownerId), viewer, extrasFor(ctx, viewer, [row]).get(row.id)!, foods.catalog);
}

/** Replaces the viewer's labels on a recipe they may label; returns the recipe as the viewer sees it */
export function setRecipeLabels(ctx: ServiceCtx, viewer: { id: string }, id: string, labelIds: string[]): Recipe {
  const row = readableRow(ctx, viewer, id);
  assertCanLabel(viewer, row, hasSaved(ctx.db, viewer.id, id));
  assertLabelsExist(ctx.db, labelIds);
  setUserRecipeLabels(ctx.db, viewer.id, id, labelIds);
  // Only the user's other devices care: nobody else sees these labels
  ctx.live.hub.publish(userTopic(viewer.id), "changed", { resource: "recipe", id });
  return getRecipe(ctx, viewer, id);
}

/** Removes the recipe and its image files */
export async function deleteRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  const row = readableRow(ctx, viewer, id);
  assertCanEdit(viewer, row);
  ctx.db.transaction((tx) => {
    markSavedRecipesDeleted(tx, [id]);
    tx.delete(recipes).where(eq(recipes.id, id)).run();
  });
  closeReportsOfRecipe(ctx, id);
  await ctx.images.removeRecipeImages(id);
  publishRecipeChanged(ctx, row, [row.visibility], { deleted: true });
  emitRecipeEvent(ctx, "recipe.deleted", row);
}
