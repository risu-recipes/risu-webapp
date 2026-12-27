import type { Page } from "@risu/shared/page";
import type { RecipeListQuery, RecipeSummary } from "@risu/shared/recipe";
import type { SQL, SQLWrapper } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import { difficultyRanges } from "@risu/shared/recipe";
import { and, asc, between, count, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { cookedEvents, recipeCategories, recipeRatings, recipes, userRecipeLabels, user as userTable } from "../../db/schema";
import { householdMembersOf } from "../households/membership";
import { CodedHttpException } from "../http/errors";
import { assertCanBrowse } from "../instance/access";
import { ownerColumns } from "../users/owners";
import { cookerIdsOf } from "./cooked";
import { householdWhere, publicWhere } from "./readerScopes";
import { summaryColumns, toSummaries } from "./recipeView";
import { matchQueryOf, recipeRank, recipeSearch } from "./search";

/** The full-text match a relevance sort ranks by; null for other sorts or without a search */
export function relevanceMatchOf(query: RecipeListQuery): string | null {
  return query.sort === "relevance" ? matchQueryOf(query.q) : null;
}

/** What the query asks of the time and the difficulty of a recipe; `communities/discoverList.ts` asks the same of recipes of other servers */
export function factsMatch(query: RecipeListQuery, totalTime: SQLWrapper, difficulty: SQLWrapper): SQL | undefined {
  const range = query.difficulty && difficultyRanges[query.difficulty];
  return and(
    // 0 is unknown, not quick
    query.totalTimeUnder ? and(gt(totalTime, 0), lt(totalTime, query.totalTimeUnder)) : undefined,
    range ? between(difficulty, range.from, range.to) : undefined
  );
}

/** What a list is sorted by, each ascending; the id decides the rest. `communities/discoverList.ts` sorts recipes of other servers by the same keys */
export function sortKeysFor(db: Db, viewer: Viewer, query: RecipeListQuery): SQL[] {
  const title = sql`lower(${recipes.title})`;
  const newest = sql`-${recipes.createdAt}`;
  switch (query.sort) {
    case "relevance":
      return relevanceMatchOf(query) ? [recipeRank, newest] : [newest];
    case "newest":
      return [newest];
    case "title":
      return [title];
    case "totalTime": {
      // No times at all means unknown, not quick: those recipes come last
      const total = sql`${recipes.prepTime} + ${recipes.cookingTime}`;
      return [sql`${total} = 0`, total, title];
    }
    case "rating": {
      // Only public recipes count their ratings; unrated ones (0) come last
      const ratings = (aggregate: SQL) => sql`-coalesce((select ${aggregate} from ${recipeRatings} where ${recipeRatings.recipeId} = ${recipes.id} and ${recipes.visibility} = 'public'), 0)`;
      return [ratings(sql`avg(${recipeRatings.stars})`), ratings(sql`count(*)`), newest];
    }
    case "notCookedRecently": {
      // Never cooked counts as 0, so it comes first; visitors have no history, so it is just by title
      const cookers = viewer ? cookerIdsOf(db, viewer.id) : [];
      if (cookers.length === 0) {
        return [title];
      }
      const last = sql`coalesce((select max(${cookedEvents.cookedAt}) from ${cookedEvents} where ${cookedEvents.recipeId} = ${recipes.id} and ${inArray(cookedEvents.userId, cookers)}), 0)`;
      return [last, title];
    }
  }
}

interface RecipeListFilter {
  ownerId?: string;
  withHousehold?: boolean;
  othersOnly?: boolean;
}

/**
 * `mine`: the viewer's own recipes. `household`: what the members of the viewer's household share (Household and Public).
 * `public`: every Public recipe; visitors only while the admin allows public content. Everything else needs an account.
 * (`all` is `listLibrary`.)
 * The public scope leaves out recipes of banned owners (but keeps the "deleted user" placeholder, which is banned so it cannot log in).
 * `filter.ownerId` narrows the scope to one owner's recipes (profile pages). `filter.withHousehold` adds the Household recipes of
 * the viewer's household to the public scope, and `filter.othersOnly` leaves out the viewer's own recipes (both for Discover).
 */
export function listRecipes(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, filter: RecipeListFilter = {}): Page<RecipeSummary> {
  const where = listWhere(ctx, viewer, query, filter);
  return where ? pageOf(ctx, viewer, query, where) : { items: [], total: 0, page: query.page, pageSize: query.pageSize };
}

/** The recipes `listRecipes` lists; null when there can be none */
export function listWhere(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, filter: RecipeListFilter = {}): SQL | undefined | null {
  const { db } = ctx;
  let where: SQL | undefined;
  if (query.scope === "public") {
    assertCanBrowse(ctx, viewer);
    where = publicWhere(db);
    const household = filter.withHousehold && viewer ? householdMembersOf(db, viewer.id) : null;
    if (household) {
      where = or(where, and(eq(recipes.visibility, "household"), inArray(recipes.ownerId, household)));
    }
  } else if (!viewer) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  } else if (query.scope === "household") {
    where = householdWhere(db, viewer.id);
    if (!where) {
      return null;
    }
  } else {
    where = eq(recipes.ownerId, viewer.id);
  }
  if (filter.ownerId) {
    where = and(where, eq(recipes.ownerId, filter.ownerId));
  }
  if (filter.othersOnly && viewer) {
    where = and(where, ne(recipes.ownerId, viewer.id));
  }
  return narrowByQuery(ctx, viewer, query, where);
}

/** Adds the filters of the query; null when nothing can match (labels need a viewer) */
export function narrowByQuery(ctx: ServiceCtx, viewer: Viewer, query: RecipeListQuery, where: SQL | undefined): SQL | undefined | null {
  const { db } = ctx;
  if (query.language) {
    where = and(where, eq(recipes.language, query.language));
  }
  where = and(where, factsMatch(query, sql`(${recipes.prepTime} + ${recipes.cookingTime})`, recipes.difficulty));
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
    .select({ recipe: summaryColumns, owner: ownerColumns })
    .from(recipes)
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .$dynamic();
  const rows = (match ? select.innerJoin(recipeSearch, and(eq(recipeSearch.recipeId, recipes.id), sql`${recipeSearch} match ${match}`)) : select)
    .where(where)
    .orderBy(...sortKeysFor(db, viewer, query).map((key) => asc(key)), asc(recipes.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  return { items: toSummaries(ctx, viewer, rows), total, page: query.page, pageSize: query.pageSize };
}
