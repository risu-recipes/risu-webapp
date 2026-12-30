import type { PlannedRecipeView } from "@risu/shared/mealPlan";
import type { Recipe } from "@risu/shared/recipe";
import type { DbCtx, ServiceCtx } from "../../context";
import type { Reader, Writer } from "../../db/connection";
import type { PlannedRecipeRow } from "../../db/schema";
import type { ReadFoods } from "../foods/peerRecipeFoods";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import { isSourceKey } from "@risu/shared/source";
import { and, eq, inArray } from "drizzle-orm";
import { chunksOf } from "../../db/chunksOf";
import { plannedRecipes } from "../../db/schema";
import { communityPicture } from "../communities/communityRecipes";
import { toCommunityRecipe } from "../communities/peerRecipeView";
import { summariesByRef } from "../communities/peerSummaries";
import { getCatalog } from "../foods/catalog";
import { readFoodsOf } from "../foods/peerRecipeFoods";
import { recipeBatchSize } from "../foods/recipeBatches";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { copyPeerRecipe } from "../recipes/copyPeerRecipe";
import { isOutsideRef, refOf, splitRef } from "../recipes/recipeRef";
import { passSourcePicture, pictureLoader } from "../sources/sourceRecipes";
import { planFor } from "./plans";

/** Copies of recipes from elsewhere in a plan, see `plannedRecipes` in the schema */

const notFound = () => new CodedHttpException(404, "not_found", "Recipe not found");

/** Planned again, the copy becomes the recipe of today. Returns its id */
export function keepCopy(tx: Writer, planId: string, { server, recipe, pictures, originalUrl }: OutsideRecipe): string {
  const content = { peerName: server.name, recipe, pictures, originalUrl };
  return tx
    .insert(plannedRecipes)
    .values({ planId, peerKey: server.key, recipeId: recipe.id, ...content })
    .onConflictDoUpdate({ target: [plannedRecipes.planId, plannedRecipes.peerKey, plannedRecipes.recipeId], set: content })
    .returning({ id: plannedRecipes.id })
    .get()
    .id;
}

/** Its id: another one when the plan keeps that recipe again by now */
export function restoreCopy(tx: Writer, copy: PlannedRecipeRow): string {
  tx.insert(plannedRecipes).values(copy).onConflictDoNothing().run();
  return copyOf(tx, copy.planId, copy.peerKey, copy.recipeId)!.id;
}

export function copiesById(db: Reader, ids: (string | null)[]): Map<string, PlannedRecipeRow> {
  const rows = db.select().from(plannedRecipes).where(inArray(plannedRecipes.id, [...new Set(ids.filter((id) => id !== null))])).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Foods and contents of a plan's copies of these recipes, by `refOf` */
export function foodsOfCopies(ctx: DbCtx, planId: string, refs: readonly string[]): Map<string, ReadFoods> {
  const catalog = getCatalog(ctx);
  const recipeIds = [...new Set(refs.filter(isOutsideRef).map((ref) => splitRef(ref).recipeId))];
  const rows = chunksOf(recipeIds, recipeBatchSize).flatMap((batch) => ctx.db.select().from(plannedRecipes).where(and(eq(plannedRecipes.planId, planId), inArray(plannedRecipes.recipeId, batch))).all());
  return new Map(rows.map(({ peerKey, recipeId, recipe }) => [refOf(recipeId, peerKey), readFoodsOf(catalog, recipe)]));
}

/** A plan's copy of one recipe from elsewhere */
export const copyOf = (db: Reader, planId: string, peerKey: string, recipeId: string): PlannedRecipeRow | undefined =>
  db.select().from(plannedRecipes).where(and(eq(plannedRecipes.planId, planId), eq(plannedRecipes.peerKey, peerKey), eq(plannedRecipes.recipeId, recipeId))).get();

export const titleOfPlannedCopy = (ctx: ServiceCtx, viewer: { id: string }, peerKey: string, recipeId: string): string | undefined =>
  copyOf(ctx.db, planFor(ctx, viewer.id).id, peerKey, recipeId)?.recipe.title;

/** Of the viewer's current plan, else 404 */
function copyInPlan(ctx: ServiceCtx, viewer: { id: string }, id: string): PlannedRecipeRow {
  const row = ctx.db.select().from(plannedRecipes).where(and(eq(plannedRecipes.id, id), eq(plannedRecipes.planId, planFor(ctx, viewer.id).id))).get();
  if (!row) throw notFound();
  return row;
}

const imagesOf = (id: string) => `/api/v1/meal-plan/recipes/${id}/images`;

export const coverThumbOf = ({ id, recipe }: PlannedRecipeRow): string | null => (recipe.hasCover ? `${imagesOf(id)}/cover-thumb?v=${recipe.imageVersion}` : null);

export function openPlannedCopy(ctx: ServiceCtx, viewer: { id: string }, id: string): PlannedRecipeView {
  const { peerKey, peerName, recipe, originalUrl } = copyInPlan(ctx, viewer, id);
  const ref = refOf(recipe.id, peerKey);
  return { ...toCommunityRecipe(ctx, viewer, { key: peerKey, name: peerName }, recipe, { originalUrl, images: imagesOf(id) }), isInDiscover: summariesByRef(ctx, viewer, [ref]).has(ref) };
}

/** `cover`, `cover-thumb` or `steps/<id>`. Only those of the copy, so nobody can make this server ask for another path */
async function pictureOf(ctx: ServiceCtx, { peerKey, recipeId, recipe, pictures }: PlannedRecipeRow, picture: string) {
  const isOfCopy = picture.startsWith("steps/") ? recipe.stepPictureIds.includes(picture.slice("steps/".length)) : recipe.hasCover;
  if (!isOfCopy) throw notFound();
  return isSourceKey(peerKey) ? passSourcePicture(ctx, pictures, picture) : communityPicture(ctx, peerKey, recipeId, picture);
}

export const plannedPicture = async (ctx: ServiceCtx, viewer: { id: string }, id: string, picture: string) => pictureOf(ctx, copyInPlan(ctx, viewer, id), picture);

/** A private recipe of the viewer, also when the server or source is gone */
export async function savePlannedCopy(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<Recipe> {
  const copy = copyInPlan(ctx, viewer, id);
  limitAction(ctx, `community-copy:${viewer.id}`, rateLimits.communityCopy);
  return copyPeerRecipe(ctx, viewer, copy.peerKey, copy.recipe, pictureLoader((picture) => pictureOf(ctx, copy, picture)));
}
