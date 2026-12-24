import type { Page } from "@risu/shared/page";
import type { RecipeListQuery, RecipeSummary } from "@risu/shared/recipe";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import { and, asc, count, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { cookedEvents, recipeCategories, recipeRatings, recipes, userRecipeLabels, user as userTable } from "../../db/schema";
import { householdMembersOf } from "../households/membership";
import { CodedHttpException } from "../http/errors";
import { assertCanBrowse } from "../instance/access";
import { ownerColumns } from "../users/owners";
import { cookerIdsOf } from "./cooked";
import { householdWhere, publicWhere } from "./readerScopes";
import { summaryColumns, toSummaries } from "./recipeView";
import { matchQueryOf, recipeSearch } from "./search";

/** The full-text match a relevance sort ranks by; null for other sorts or without a search */
function relevanceMatchOf(query: RecipeListQuery): string | null {
  return query.sort === "relevance" ? matchQueryOf(query.q) : null;
}

function orderingFor(db: Db, viewer: Viewer, query: RecipeListQuery) {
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
      return empty;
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
    .select({ recipe: summaryColumns, owner: ownerColumns })
    .from(recipes)
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .$dynamic();
  const rows = (match ? select.innerJoin(recipeSearch, and(eq(recipeSearch.recipeId, recipes.id), sql`${recipeSearch} match ${match}`)) : select)
    .where(where)
    .orderBy(...orderingFor(db, viewer, query))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  return { items: toSummaries(ctx, viewer, rows), total, page: query.page, pageSize: query.pageSize };
}
