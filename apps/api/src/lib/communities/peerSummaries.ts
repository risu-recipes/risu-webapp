import type { CommunityRecipeSummary, DiscoverRecipe } from "@risu/shared/community";
import type { ServiceCtx } from "../../context";
import type { PeerRecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { inArray } from "drizzle-orm";
import { peerRecipes } from "../../db/schema";
import { ownCopiesOf } from "../recipes/ownCopies";
import { refOf, splitRef } from "../recipes/recipeRef";
import { summariesFor } from "../recipes/recipeView";
import { shownSources } from "../sources/sources";
import { serverNamesByKey } from "./communities";
import { localCategories, peerImageUrls } from "./peerRecipeView";

/** By row id */
export function peerSummaries(ctx: ServiceCtx, viewer: Viewer, ids: number[]): Map<number, CommunityRecipeSummary> {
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

/** Recipes stored here and from elsewhere, by `refOf`. Without those the viewer cannot see (any more) */
export function summariesByRef(ctx: ServiceCtx, viewer: { id: string }, refs: readonly string[]): Map<string, DiscoverRecipe> {
  const parts = refs.map(splitRef);
  const wanted = new Set(refs);
  const names = new Set([...serverNamesByKey(ctx).keys(), ...shownSources(ctx).map(({ key }) => key)]);
  const outsideIds = parts.flatMap(({ peerKey, recipeId }) => (peerKey ? [recipeId] : []));
  const rows = ctx.db.select({ id: peerRecipes.id, peerKey: peerRecipes.peerKey, recipeId: peerRecipes.recipeId }).from(peerRecipes).where(inArray(peerRecipes.recipeId, outsideIds)).all().filter(({ peerKey, recipeId }) => names.has(peerKey) && wanted.has(refOf(recipeId, peerKey)));
  const outside = peerSummaries(ctx, viewer, rows.map(({ id }) => id));
  return new Map<string, DiscoverRecipe>([
    ...summariesFor(ctx, viewer, parts.flatMap(({ peerKey, recipeId }) => (peerKey ? [] : [recipeId]))),
    ...rows.map(({ id, peerKey, recipeId }) => [refOf(recipeId, peerKey), outside.get(id)!] as const),
  ]);
}
