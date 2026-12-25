import type { CommunityName, CommunityRecipe, CommunityReportInput } from "@risu/shared/community";
import type { ErrorCode } from "@risu/shared/errors";
import type { PeerRecipe } from "@risu/shared/peer";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { AuthUser } from "../auth/types";
import type { PeerContact } from "./communities";
import { peerRecipeAnswerSchema } from "@risu/shared/peer";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { peerRecipes, peers, recipes } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { publishRecipeChanged } from "../recipes/recipeEvents";
import { saveRecipeCover, saveRecipeStepPicture } from "../recipes/recipePictures";
import { findRecipeRow } from "../recipes/recipeRows";
import { insertImportedRecipe } from "../recipes/recipes";
import { getRecipe } from "../recipes/recipeView";
import { emitRecipeEvent } from "../webhooks/events";
import { inShared, listCommunities, listPeers, othersIn, serverNamesByKey } from "./communities";
import { PeerError, peerError } from "./peerError";
import { localCategories, toCommunityRecipe } from "./peerRecipeView";

/** Recipes of other servers, for the people of this one */

/** For all pictures of a copy together. A server that sends each of them slowly must not keep this one busy for hours */
const maxCopyMs = 2 * 60 * 1000;

const notFound = () => new CodedHttpException(404, "not_found", "Recipe not found");

export function communityNames(ctx: ServiceCtx): CommunityName[] {
  const names = serverNamesByKey(ctx);
  return listCommunities(ctx).map(({ id, list }) => ({ id, name: list.name, servers: othersIn(ctx, list).map(({ key, name }) => ({ key, name: names.get(key) ?? name })) }));
}

const isListed = (key: string, recipeId: string) => and(eq(peerRecipes.peerKey, key), eq(peerRecipes.recipeId, recipeId));

/** Only what is in the list can be asked for, so nobody makes this server send whatever they like to another one */
function listedRecipe(ctx: ServiceCtx, key: string, recipeId: string): PeerContact {
  const contact = listPeers(ctx).get(key);
  if (!contact || !ctx.db.select({ id: peerRecipes.id }).from(peerRecipes).where(isListed(key, recipeId)).get()) {
    throw notFound();
  }
  return contact;
}

async function askRecipe(ctx: ServiceCtx, contact: PeerContact, recipeId: string): Promise<PeerRecipe> {
  try {
    const { recipe } = await inShared(contact, (to) => ctx.communities.transport.ask(to, { path: `/recipes/${recipeId}` }, peerRecipeAnswerSchema));
    return recipe;
  } catch (error) {
    if (error instanceof PeerError && error.code === "not_found") {
      // Deleted or private since the list was read
      ctx.db.delete(peerRecipes).where(isListed(contact.key, recipeId)).run();
      throw notFound();
    }
    throw error;
  }
}

/** The whole recipe, asked from its server now and not kept */
export async function openCommunityRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<CommunityRecipe> {
  const contact = listedRecipe(ctx, key, recipeId);
  return toCommunityRecipe(ctx, viewer, { key, name: serverNamesByKey(ctx).get(key) ?? contact.name }, await askRecipe(ctx, contact, recipeId));
}

/** `cover`, `cover-thumb` or `steps/<id>` */
const askPicture = (ctx: ServiceCtx, contact: PeerContact, recipeId: string, picture: string) => inShared(contact, (to) => ctx.communities.transport.picture(to, { path: `/recipes/${recipeId}/images/${picture}` }));

/**
 * A picture for the browser. While its server is known not to answer that is said at once: a page of Discover asks for
 * many, and each would wait for the whole time limit. Asking for one has the server looked at again soon.
 */
export async function communityPicture(ctx: ServiceCtx, key: string, recipeId: string, picture: string) {
  const contact = listedRecipe(ctx, key, recipeId);
  if (ctx.db.select({ failingSince: peers.failingSince }).from(peers).where(eq(peers.key, key)).get()?.failingSince) {
    ctx.communities.changedAt(key);
    throw peerError("server_unreachable");
  }
  try {
    return await askPicture(ctx, contact, recipeId, picture);
  } catch (error) {
    if (error instanceof PeerError && error.code === "server_unreachable") {
      ctx.communities.changedAt(key);
    }
    throw error;
  }
}

/** The other server has no such picture after all, or one that cannot be read here. The copy does without it */
const missingPicture = new Set<ErrorCode>(["not_found", "unsupported_image", "image_too_large"]);

async function copyPicture(ctx: ServiceCtx, contact: PeerContact, recipeId: string, picture: string, save: (bytes: Uint8Array) => Promise<void>): Promise<void> {
  try {
    const { body } = await askPicture(ctx, contact, recipeId, picture);
    await save(new Uint8Array(await new Response(body).arrayBuffer()));
  } catch (error) {
    if (!(error instanceof CodedHttpException) || !missingPicture.has(error.code)) {
      throw error;
    }
  }
}

async function copyPictures(ctx: ServiceCtx, contact: PeerContact, recipe: PeerRecipe, copyId: string): Promise<void> {
  const until = Date.now() + maxCopyMs;
  if (recipe.hasCover) {
    await copyPicture(ctx, contact, recipe.id, "cover", (bytes) => saveRecipeCover(ctx, copyId, bytes, recipe.coverPosition));
  }
  const steps = new Set(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id)));
  for (const stepId of recipe.stepPictureIds.filter((id) => steps.has(id))) {
    if (Date.now() > until) {
      throw peerError("server_unreachable");
    }
    await copyPicture(ctx, contact, recipe.id, `steps/${stepId}`, (bytes) => saveRecipeStepPicture(ctx, copyId, stepId, bytes));
  }
}

/** The viewer's own private copy with its pictures, like `copyRecipe` for a recipe of this server. Nothing is left when the other server stops answering halfway */
export async function copyCommunityRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<Recipe> {
  const contact = listedRecipe(ctx, key, recipeId);
  limitAction(ctx, `community-copy:${viewer.id}`, rateLimits.communityCopy);
  const original = await askRecipe(ctx, contact, recipeId);
  const { categoryIds } = localCategories(ctx.db).match(original.categories);
  // With its origin from the start: getting the pictures takes a while, and Discover shows meanwhile that there is a copy
  const origin = { basedOnRecipeId: original.id, basedOnPeerKey: key, basedOnTitle: original.title, basedOnOwnerName: original.ownerName };
  const { id } = insertImportedRecipe(ctx, viewer.id, { ...original, visibility: "private", rating: null, categoryIds }, new Date(), origin);
  try {
    await copyPictures(ctx, contact, original, id);
  } catch (error) {
    ctx.db.delete(recipes).where(eq(recipes.id, id)).run();
    await ctx.images.removeRecipeImages(id);
    throw error;
  }
  const copy = findRecipeRow(ctx.db, id);
  if (!copy) {
    // Deleted while the pictures came in
    await ctx.images.removeRecipeImages(id);
    throw notFound();
  }
  publishRecipeChanged(ctx, copy, ["private"]);
  emitRecipeEvent(ctx, "recipe.created", copy);
  return getRecipe(ctx, viewer, id);
}

/** Sends a report to the server the recipe is on, whose admins decide. It learns the name of this server, not who reported */
export async function reportCommunityRecipe(ctx: ServiceCtx, viewer: AuthUser, key: string, recipeId: string, report: CommunityReportInput): Promise<void> {
  const contact = listedRecipe(ctx, key, recipeId);
  limitAction(ctx, `report:${viewer.id}`, rateLimits.report, "You sent too many reports, try again later");
  await inShared(contact, async (to) => {
    // What somebody wrote only goes out once it is sure who is at the address
    await ctx.communities.transport.ask(to, { path: `/recipes/${recipeId}` }, z.object({}));
    await ctx.communities.transport.ask(to, { method: "POST", path: "/reports", body: { recipeId, ...report } }, z.object({}));
  });
}
