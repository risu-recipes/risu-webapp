import type { CommunityName, CommunityRecipe, CommunityReportInput, CommunityServer } from "@risu/shared/community";
import type { PeerRecipe } from "@risu/shared/peer";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { AuthUser } from "../auth/types";
import type { PeerContact } from "./communities";
import { peerRecipeAnswerSchema } from "@risu/shared/peer";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { peerRecipes, peers } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { copyPeerRecipe } from "../recipes/copyPeerRecipe";
import { inShared, listCommunities, listPeers, othersIn, serverNamesByKey } from "./communities";
import { PeerError, peerError } from "./peerError";
import { toCommunityRecipe } from "./peerRecipeView";

/** Total for all pictures: a slow server must not tie this one up for hours */
const maxCopyMs = 2 * 60 * 1000;

const notFound = () => new CodedHttpException(404, "not_found", "Recipe not found");

export function communityNames(ctx: ServiceCtx): CommunityName[] {
  const names = serverNamesByKey(ctx);
  return listCommunities(ctx).map(({ id, list }) => ({ id, name: list.name, servers: othersIn(ctx, list).map(({ key, name }) => ({ key, name: names.get(key) ?? name })) }));
}

const isListed = (key: string, recipeId: string) => and(eq(peerRecipes.peerKey, key), eq(peerRecipes.recipeId, recipeId));

/** Only listed recipes, so nobody can make this server send arbitrary requests */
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

/** Fetched now */
export async function readCommunityRecipe(ctx: ServiceCtx, key: string, recipeId: string): Promise<{ server: CommunityServer; recipe: PeerRecipe }> {
  const contact = listedRecipe(ctx, key, recipeId);
  return { server: { key, name: serverNamesByKey(ctx).get(key) ?? contact.name }, recipe: await askRecipe(ctx, contact, recipeId) };
}

export async function openCommunityRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<CommunityRecipe> {
  const { server, recipe } = await readCommunityRecipe(ctx, key, recipeId);
  return toCommunityRecipe(ctx, viewer, server, recipe);
}

/** `cover`, `cover-thumb` or `steps/<id>` */
const askPicture = (ctx: ServiceCtx, contact: PeerContact, recipeId: string, picture: string) => inShared(contact, (to) => ctx.communities.transport.picture(to, { path: `/recipes/${recipeId}/images/${picture}` }));

/** Fails fast for unanswering servers (Discover asks many) and schedules a recheck */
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

/** Null for one that is gone */
async function pictureBytes(ctx: ServiceCtx, contact: PeerContact, recipeId: string, picture: string): Promise<Uint8Array | null> {
  try {
    const { body } = await askPicture(ctx, contact, recipeId, picture);
    return new Uint8Array(await new Response(body).arrayBuffer());
  } catch (error) {
    if (error instanceof PeerError && error.code === "not_found") return null;
    throw error;
  }
}

/** All or nothing: removed again if the server stops halfway */
export async function copyCommunityRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<Recipe> {
  const contact = listedRecipe(ctx, key, recipeId);
  limitAction(ctx, `community-copy:${viewer.id}`, rateLimits.communityCopy);
  const original = await askRecipe(ctx, contact, recipeId);
  const until = Date.now() + maxCopyMs;
  return copyPeerRecipe(ctx, viewer, key, original, (picture) => {
    if (Date.now() > until) throw peerError("server_unreachable");
    return pictureBytes(ctx, contact, original.id, picture);
  });
}

/** The server's admins decide. It learns our server name, not the reporter */
export async function reportCommunityRecipe(ctx: ServiceCtx, viewer: AuthUser, key: string, recipeId: string, report: CommunityReportInput): Promise<void> {
  const contact = listedRecipe(ctx, key, recipeId);
  limitAction(ctx, `report:${viewer.id}`, rateLimits.report, "You sent too many reports, try again later");
  await inShared(contact, async (to) => {
    // Verify the address before sending user-written text
    await ctx.communities.transport.ask(to, { path: `/recipes/${recipeId}` }, z.object({}));
    await ctx.communities.transport.ask(to, { method: "POST", path: "/reports", body: { recipeId, ...report } }, z.object({}));
  });
}
