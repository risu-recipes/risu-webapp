import type { Context } from "hono";
import type { AppContext } from "../context";
import type { PeerEnv } from "../lib/communities/peerRequests";
import type { ImageRef } from "../lib/storage/keys";
import { peerEntriesRequestSchema, peerInviteRequestSchema, peerJoinRequestSchema, peerListsSchema, peerProtocol, peerReportSchema } from "@risu/shared/peer";
import { serversKnownTo } from "../lib/communities/communities";
import { applyLists, ownEntry } from "../lib/communities/membership";
import { entryFor, isPublicHere, ownPeerRecipe } from "../lib/communities/ownRecipes";
import { ownPeerKeys } from "../lib/communities/peerKeysStore";
import { acceptJoin, acceptLeave, describeInvite, listsFor, tellMembers } from "../lib/communities/peerRequests";
import { CodedHttpException } from "../lib/http/errors";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { limitAction } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";
import { imageNotFound, sendImage } from "../lib/images/sendImage";
import { createServerReport } from "../lib/reports/reports";
import { isSafeId } from "../lib/storage/keys";

type PeerContext = Context<PeerEnv>;

const recipeNotFound = () => new CodedHttpException(404, "not_found", "Recipe not found");
const ownName = (ctx: AppContext) => ownEntry(ctx, new Date()).name;

/** Every answer names the version of the format */
const say = (c: Context, answer: object) => c.json({ protocol: peerProtocol, ...answer });

export function getPeerInfo(ctx: AppContext) {
  return (c: Context) => say(c, { key: ownPeerKeys(ctx).publicKey, name: ownName(ctx), run: ctx.communities.runId });
}

export function postInviteInfo(ctx: AppContext) {
  return async (c: Context) => say(c, describeInvite(ctx, peerInviteRequestSchema.parse(await parseJsonBody(c)).token));
}

export function postPeerJoin(ctx: AppContext) {
  return async (c: PeerContext) => {
    const signer = c.get("signer");
    const lists = await acceptJoin(ctx, signer, peerJoinRequestSchema.parse(await parseJsonBody(c)));
    tellMembers(ctx, signer.communityId);
    return say(c, { lists });
  };
}

export function getMembers(ctx: AppContext) {
  return (c: PeerContext) => say(c, { lists: listsFor(ctx, c) });
}

/**
 * Answers with this server's lists, so the sender catches up when it was the one that missed something. The lists come
 * first and whether the sender is a member after: it may be in the community only since a list this server missed.
 */
export function postMembers(ctx: AppContext) {
  return async (c: PeerContext) => {
    const { lists } = peerListsSchema.parse(await parseJsonBody(c));
    const { communityId } = c.get("signer");
    if (applyLists(ctx, communityId, lists).becameAdmin) {
      tellMembers(ctx, communityId);
    }
    // Nothing left to answer with when the lists left this server out
    return say(c, { lists: listsFor(ctx, c) });
  };
}

export function postPeerLeave(ctx: AppContext) {
  return async (c: PeerContext) => {
    await acceptLeave(ctx, c.get("community"), c.get("member"));
    return say(c, {});
  };
}

export function postChanged(ctx: AppContext) {
  return (c: PeerContext) => {
    ctx.communities.changedAt(c.get("member").key);
    return say(c, {});
  };
}

export function postPeerReport(ctx: AppContext) {
  return async (c: PeerContext) => {
    const { key, name } = c.get("member");
    const report = peerReportSchema.parse(await parseJsonBody(c));
    limitAction(ctx, `peer-report:${key}`, rateLimits.peerReport);
    if (!createServerReport(ctx, { key, name }, report)) {
      throw recipeNotFound();
    }
    return say(c, {});
  };
}

export function getPeerOverview(ctx: AppContext) {
  return (c: PeerContext) => {
    const known = serversKnownTo(ctx, c.get("member").key);
    const recipes = [...ctx.communities.entries().values()].map((entry) => entryFor(entry, known)).map(({ id, version }) => ({ id, version }));
    return say(c, { name: ownName(ctx), recipes });
  };
}

export function postPeerEntries(ctx: AppContext) {
  return async (c: PeerContext) => {
    const { ids } = peerEntriesRequestSchema.parse(await parseJsonBody(c));
    const entries = ctx.communities.entries();
    const known = serversKnownTo(ctx, c.get("member").key);
    return say(c, { entries: ids.flatMap((id) => entries.get(id) ?? []).map((entry) => entryFor(entry, known)) });
  };
}

export function getPeerRecipe(ctx: AppContext) {
  return (c: PeerContext) => {
    const recipe = ownPeerRecipe(ctx, pathParam(c, "id"));
    if (!recipe) {
      throw recipeNotFound();
    }
    return say(c, { recipe });
  };
}

function servePeer(ctx: AppContext, ref: (c: Context, recipeId: string) => ImageRef) {
  return (c: PeerContext) => {
    const recipeId = pathParam(c, "id");
    const stepId = c.req.param("stepId");
    if (!isSafeId(recipeId) || (stepId !== undefined && !isSafeId(stepId))) {
      throw imageNotFound();
    }
    return sendImage(ctx, c, ref(c, recipeId), isPublicHere(ctx, recipeId), false);
  };
}

export const getPeerCover = (ctx: AppContext) => servePeer(ctx, (_c, recipeId) => ({ kind: "cover", recipeId }));
export const getPeerCoverThumb = (ctx: AppContext) => servePeer(ctx, (_c, recipeId) => ({ kind: "cover-thumb", recipeId }));
export const getPeerStepPicture = (ctx: AppContext) => servePeer(ctx, (c, recipeId) => ({ kind: "step", recipeId, stepId: pathParam(c, "stepId") }));
