import type { CommunityRecipeSummary, DiscoverRecipe } from "@risu/shared/community";
import type { Page } from "@risu/shared/page";
import type { DiscoverQuery, RecipeListQuery } from "@risu/shared/recipe";
import type { SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { PeerRecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { discoverSortOf } from "@risu/shared/recipe";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { alias, sqliteTable, text, unionAll } from "drizzle-orm/sqlite-core";
import { peerRecipes, peers, recipes } from "../../db/schema";
import { ownCopiesOf } from "../recipes/ownCopies";
import { listRecipes, listWhere, relevanceMatchOf, sortKeysFor } from "../recipes/recipeList";
import { summariesFor } from "../recipes/recipeView";
import { matchQueryOf, recipeSearch } from "../recipes/search";
import { isAnswering } from "./answering";
import { listCommunities, othersIn, serverNamesByKey } from "./communities";
import { ownPeerKeys } from "./peerKeysStore";
import { localCategories, peerImageUrls } from "./peerRecipeView";

/** The FTS5 index over the recipes of other servers, kept in step by triggers like `recipe_search`; its row numbers are the ids of `peer_recipes` */
const peerRecipeSearch = sqliteTable("peer_recipe_search", { rowid: text("rowid") });

/** The servers whose recipes the query asks for: those of one community, or of all */
function keysFor(ctx: ServiceCtx, from: string): string[] {
  const chosen = listCommunities(ctx).filter(({ id }) => from === "everywhere" || id === from);
  return [...new Set(chosen.flatMap(({ list }) => othersIn(ctx, list).map(({ key }) => key)))];
}

/** Those of these servers whose recipes are shown */
function answeringOf(db: Db, keys: string[], now: Date): string[] {
  return db.select({ key: peers.key }).from(peers).where(and(inArray(peers.key, keys), isAnswering(now))).all().map((row) => row.key);
}

/** What the query asks of a recipe of another server; `table` is `peer_recipes` or an alias of it */
function matches(db: Db, query: RecipeListQuery, table: Record<"id" | "language" | "categoryNames", SQLiteColumn>): SQL | undefined {
  const match = matchQueryOf(query.q);
  const categoryNames = query.category ? localCategories(db).namesOf(query.category) : null;
  return and(
    query.language ? eq(table.language, query.language) : undefined,
    match ? sql`${table.id} in (select rowid from ${peerRecipeSearch} where ${peerRecipeSearch} match ${match})` : undefined,
    categoryNames ? sql`exists (select 1 from json_each(${table.categoryNames}) where ${inArray(sql`value`, categoryNames)})` : undefined
  );
}

/**
 * Recipes of these servers, without copies whose original is in the list as well. An original that the query does not find
 * is not: its copy may be a translation, or renamed. `ours` are the recipes of this server in the list, the viewer's included.
 */
function peerWhere(ctx: ServiceCtx, query: RecipeListQuery, keys: string[], ours: SQL | null | undefined): SQL | undefined {
  const { db } = ctx;
  const original = alias(peerRecipes, "original");
  const isOriginal = and(eq(original.peerKey, peerRecipes.copyOfPeerKey), eq(original.recipeId, peerRecipes.copyOfRecipeId), inArray(original.peerKey, keys), matches(db, query, original));
  const isCopyOfOurs = ours && sql`(${peerRecipes.copyOfPeerKey} = ${ownPeerKeys(ctx).publicKey} and ${inArray(peerRecipes.copyOfRecipeId, db.select({ id: recipes.id }).from(recipes).where(ours))})`;
  return and(
    inArray(peerRecipes.peerKey, keys),
    matches(db, query, peerRecipes),
    sql`not exists (select 1 from ${peerRecipes} as ${original} where ${isOriginal})`,
    isCopyOfOurs ? sql`${isCopyOfOurs} is not true` : undefined
  );
}

/** Public copies made here give way to their original too; a Household one stays, as only the household sees it */
function withoutCopiesOf(db: Db, query: RecipeListQuery, keys: string[]): SQL {
  const isOriginal = and(eq(peerRecipes.peerKey, recipes.basedOnPeerKey), eq(peerRecipes.recipeId, recipes.basedOnRecipeId), inArray(peerRecipes.peerKey, keys), matches(db, query, peerRecipes));
  return sql`not (${recipes.visibility} = 'public' and ${recipes.basedOnPeerKey} is not null and exists (select 1 from ${peerRecipes} where ${isOriginal}))`;
}

/** The same keys as `sortKeysFor`, for a recipe of another server */
function peerSortKeys(query: RecipeListQuery): SQL[] {
  const title = sql`lower(${peerRecipes.title})`;
  const newest = sql`-${peerRecipes.createdAt}`;
  switch (query.sort) {
    case "relevance":
      return relevanceMatchOf(query) ? [sql`bm25(${peerRecipeSearch})`, newest] : [newest];
    case "newest":
      return [newest];
    case "title":
      return [title];
    case "totalTime":
      return [sql`${peerRecipes.totalTime} = 0`, sql`${peerRecipes.totalTime}`, title];
    case "rating":
      return [sql`-${peerRecipes.stars}`, sql`-${peerRecipes.ratingCount}`, newest];
    case "notCookedRecently":
      // Nobody can mark one as cooked, so like every recipe never cooked
      return [sql`0`, title];
  }
}

const keyNames = ["first", "second", "third"] as const;

/** Both sides of the union need the same columns: the sort keys, filled up with zeros */
function keyColumns(keys: SQL[]) {
  const column = (index: number) => sql<number | string>`${keys[index] ?? sql`0`}`.as(keyNames[index]!);
  return { first: column(0), second: column(1), third: column(2) };
}

function peerSelect(db: Db, query: RecipeListQuery, where: SQL | undefined) {
  const match = relevanceMatchOf(query);
  const select = db.select({ peerRow: sql<number | null>`${peerRecipes.id}`.as("peer_row"), id: sql<string>`${peerRecipes.recipeId}`.as("id"), ...keyColumns(peerSortKeys(query)) }).from(peerRecipes).$dynamic();
  return (match ? select.innerJoin(peerRecipeSearch, sql`${peerRecipeSearch}.rowid = ${peerRecipes.id} and ${peerRecipeSearch} match ${match}`) : select).where(where);
}

function ownSelect(db: Db, viewer: Viewer, query: RecipeListQuery, where: SQL | undefined) {
  const match = relevanceMatchOf(query);
  const keys = sortKeysFor(db, viewer, query);
  // Without a history of the viewer there is only the title; the other side always has both keys
  const padded = query.sort === "notCookedRecently" && keys.length === 1 ? [sql`0`, ...keys] : keys;
  const select = db.select({ peerRow: sql<number | null>`null`.as("peer_row"), id: sql<string>`${recipes.id}`.as("id"), ...keyColumns(padded) }).from(recipes).$dynamic();
  return (match ? select.innerJoin(recipeSearch, and(eq(recipeSearch.recipeId, recipes.id), sql`${recipeSearch} match ${match}`)) : select).where(where);
}

function peerSummaries(ctx: ServiceCtx, viewer: Viewer, ids: number[]): Map<number, CommunityRecipeSummary> {
  const names = serverNamesByKey(ctx);
  const local = localCategories(ctx.db);
  const rows = ctx.db.select().from(peerRecipes).where(inArray(peerRecipes.id, ids)).all();
  const myCopyOf = ownCopiesOf(ctx.db, viewer, rows);
  const toSummary = ({ peerKey, entry }: PeerRecipeRow): CommunityRecipeSummary => {
    const { coverUrl, coverThumbUrl } = peerImageUrls(peerKey, { ...entry, stepPictureIds: [] });
    return {
      id: entry.id,
      server: { key: peerKey, name: names.get(peerKey) ?? "" },
      ownerName: entry.ownerName,
      title: entry.title,
      description: entry.description,
      language: entry.language,
      difficulty: entry.difficulty,
      prepTime: entry.prepTime,
      cookingTime: entry.cookingTime,
      totalTime: entry.prepTime + entry.cookingTime,
      ...local.match(entry.categories),
      stars: entry.stars,
      myCopyId: myCopyOf({ peerKey, recipeId: entry.id }),
      coverUrl,
      coverThumbUrl,
      coverPosition: entry.coverPosition,
      createdAt: entry.createdAt,
    };
  };
  return new Map(rows.map((row) => [row.id, toSummary(row)]));
}

/**
 * Discover: the public recipes of this server (and the viewer's household, without the viewer's own), and with `from`
 * those of the servers it shares a community with, in one order. Visitors only get this server's: the others agreed to
 * share with the people here, not with everybody on the internet.
 */
export function listDiscover(ctx: ServiceCtx, viewer: Viewer, discover: DiscoverQuery, now = new Date()): Page<DiscoverRecipe> {
  const { from, ...rest } = discover;
  const query: RecipeListQuery = { ...rest, sort: discoverSortOf(discover), scope: "public" };
  const filter = { withHousehold: true, othersOnly: true };
  const keys = viewer && from !== "here" ? keysFor(ctx, from) : [];
  if (from === "here" || !viewer || (from === "everywhere" && keys.length === 0)) {
    return listRecipes(ctx, viewer, query, filter);
  }
  const { db } = ctx;
  const own = from === "everywhere" ? listWhere(ctx, viewer, query, filter) : null;
  // Labels are personal and only for recipes of this server
  const shown = answeringOf(db, keys, now);
  const ours = own && listWhere(ctx, viewer, query, { withHousehold: true });
  const others = query.label ? sql`false` : peerWhere(ctx, query, shown, ours);
  const ownWhere = own ? and(own, query.label ? undefined : withoutCopiesOf(db, query, shown)) : sql`false`;
  const found = unionAll(ownSelect(db, viewer, query, ownWhere), peerSelect(db, query, others)).as("found");
  const rows = db.select().from(found).orderBy(asc(found.first), asc(found.second), asc(found.third), asc(found.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize).all();
  const totalOf = (value: { value: number } | undefined) => value?.value ?? 0;
  const total = totalOf(db.select({ value: count() }).from(recipes).where(ownWhere).get()) + totalOf(db.select({ value: count() }).from(peerRecipes).where(others).get());
  const ownById = summariesFor(ctx, viewer, rows.filter((row) => row.peerRow === null).map((row) => row.id));
  const othersById = peerSummaries(ctx, viewer, rows.flatMap((row) => row.peerRow ?? []));
  const items = rows.map((row): DiscoverRecipe | undefined => (row.peerRow === null ? ownById.get(row.id) : othersById.get(row.peerRow))).filter((recipe) => recipe !== undefined);
  return { items, total, page: query.page, pageSize: query.pageSize };
}
