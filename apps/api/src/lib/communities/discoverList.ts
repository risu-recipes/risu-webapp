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
import { alias, unionAll } from "drizzle-orm/sqlite-core";
import { peerRecipes, peers, recipes } from "../../db/schema";
import { ownCopiesOf } from "../recipes/ownCopies";
import { factsMatch, listRecipes, listWhere, relevanceMatchOf, sortKeysFor } from "../recipes/recipeList";
import { summariesFor } from "../recipes/recipeView";
import { matchQueryOf, peerRecipeRank, peerRecipeSearch, recipeSearch } from "../recipes/search";
import { shownSources } from "../sources/sources";
import { isAnswering } from "./answering";
import { listCommunities, othersIn, serverNamesByKey } from "./communities";
import { ownPeerKeys } from "./peerKeysStore";
import { localCategories, peerImageUrls } from "./peerRecipeView";

function keysFor(ctx: ServiceCtx, from: string): string[] {
  const chosen = listCommunities(ctx).filter(({ id }) => from === "everywhere" || id === from);
  const sources = shownSources(ctx).filter(({ key }) => from === "everywhere" || key === from);
  return [...new Set([...chosen.flatMap(({ list }) => othersIn(ctx, list)), ...sources].map(({ key }) => key))];
}

function answeringOf(db: Db, keys: string[], now: Date): string[] {
  return db.select({ key: peers.key }).from(peers).where(and(inArray(peers.key, keys), isAnswering(now))).all().map((row) => row.key);
}

/** `table` is `peer_recipes` or an alias */
function matches(db: Db, query: RecipeListQuery, table: Record<"id" | "language" | "categoryNames" | "totalTime" | "entry", SQLiteColumn>): SQL | undefined {
  const match = matchQueryOf(query.q);
  const categoryNames = query.category ? localCategories(db).namesOf(query.category) : null;
  return and(
    query.language ? eq(table.language, query.language) : undefined,
    factsMatch(query, table.totalTime, sql`(${table.entry} ->> '$.difficulty')`),
    match ? sql`${table.id} in (select rowid from ${peerRecipeSearch} where ${peerRecipeSearch} match ${match})` : undefined,
    categoryNames ? sql`exists (select 1 from json_each(${table.categoryNames}) where ${inArray(sql`value`, categoryNames)})` : undefined
  );
}

/**
 * Drops copies whose original also matches (a translated or renamed copy stays). `ours`: this server's listed
 * recipes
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

/** Public local copies give way too; Household copies stay */
function withoutCopiesOf(db: Db, query: RecipeListQuery, keys: string[]): SQL {
  const isOriginal = and(eq(peerRecipes.peerKey, recipes.basedOnPeerKey), eq(peerRecipes.recipeId, recipes.basedOnRecipeId), inArray(peerRecipes.peerKey, keys), matches(db, query, peerRecipes));
  return sql`not (${recipes.visibility} = 'public' and ${recipes.basedOnPeerKey} is not null and exists (select 1 from ${peerRecipes} where ${isOriginal}))`;
}

/** Same keys as `sortKeysFor` */
function peerSortKeys(query: RecipeListQuery): SQL[] {
  const title = sql`lower(${peerRecipes.title})`;
  const newest = sql`-${peerRecipes.createdAt}`;
  switch (query.sort) {
    case "relevance":
      return relevanceMatchOf(query) ? [peerRecipeRank, newest] : [newest];
    case "newest":
      return [newest];
    case "title":
      return [title];
    case "totalTime":
      return [sql`${peerRecipes.totalTime} = 0`, sql`${peerRecipes.totalTime}`, title];
    case "rating":
      return [sql`-${peerRecipes.stars}`, sql`-${peerRecipes.ratingCount}`, newest];
    case "notCookedRecently":
      // Peer recipes count as never cooked
      return [sql`0`, title];
  }
}

const keyNames = ["first", "second", "third"] as const;

/** Union sides need equal columns: pad sort keys with zeros */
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
  // Without cooking history there is only the title key; peers have both
  const padded = query.sort === "notCookedRecently" && keys.length === 1 ? [sql`0`, ...keys] : keys;
  const select = db.select({ peerRow: sql<number | null>`null`.as("peer_row"), id: sql<string>`${recipes.id}`.as("id"), ...keyColumns(padded) }).from(recipes).$dynamic();
  return (match ? select.innerJoin(recipeSearch, and(eq(recipeSearch.recipeId, recipes.id), sql`${recipeSearch} match ${match}`)) : select).where(where);
}

function peerSummaries(ctx: ServiceCtx, viewer: Viewer, ids: number[]): Map<number, CommunityRecipeSummary> {
  const names = new Map([...serverNamesByKey(ctx), ...shownSources(ctx).map(({ key, name }) => [key, name] as const)]);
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
 * This server's public and household recipes (not own), plus peers and sources with `from`. Visitors get local only: peers
 * shared with members, not the internet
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
  // Labels are local only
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
