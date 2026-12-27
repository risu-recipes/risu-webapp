import type { PeerInvite, peerJoinRequestSchema, PeerMember, SignedMemberList } from "@risu/shared/peer";
import type { Context, MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { AppContext, ServiceCtx } from "../../context";
import type { Community } from "./communities";
import { maxCommunityMembers, peerInfoSchema } from "@risu/shared/peer";
import { appOrigin } from "../config/appUrl";
import { CodedHttpException } from "../http/errors";
import { runLogged } from "../jobs/every";
import { findCommunity, memberOf } from "./communities";
import { claimCommunityInvite, findOpenCommunityInvite } from "./invites";
import { notifyCommunityJoined } from "./joinNotice";
import { assertNotPassingOn, changeList, distribute, listsOf } from "./membership";
import { peerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";
import { answerHeader, readSignature, signatureHeaders } from "./peerSignature";

export interface PeerEnv {
  Variables: {
    /** Not necessarily a member */
    signer: { key: string; communityId: string };
    community: Community;
    member: PeerMember;
  };
}

/** 401 unless signed by the named key; refusals are signed too. Authorisation comes later */
export function requireSignature(ctx: AppContext): MiddlewareHandler<PeerEnv> {
  return async (c, next) => {
    const { headers } = c.req.raw;
    const { pathname, search } = new URL(c.req.url);
    const signer = signatureHeaders(headers) && readSignature(headers, { method: c.req.method, origin: appOrigin(ctx.config), path: `${pathname}${search}`, body: c.req.method === "GET" ? "" : await c.req.text() });
    if (!signer) {
      throw new CodedHttpException(401, "unauthorized", "The request is not signed, or its signature does not hold here");
    }
    c.set("signer", signer);
    await next();
    c.header(...answerHeader(ownPeerKeys(ctx), headers));
  };
}

export function requireMember(ctx: AppContext): MiddlewareHandler<PeerEnv> {
  return async (c, next) => {
    const { key, communityId } = c.get("signer");
    const community = findCommunity(ctx, communityId);
    const member = community && memberOf(community.list, key);
    if (!community || !member) {
      throw new CodedHttpException(409, "community_unknown", "This server does not share the community with you");
    }
    c.set("community", community);
    c.set("member", member);
    await next();
  };
}

/** Also for former members: that is how they learn they are out */
export function listsFor(ctx: ServiceCtx, c: Context<PeerEnv>): SignedMemberList[] {
  const { key, communityId } = c.get("signer");
  const community = findCommunity(ctx, communityId);
  if (!community || !(memberOf(community.list, key) || community.former.includes(key))) {
    throw new CodedHttpException(409, "community_unknown", "This server does not share the community with you");
  }
  return listsOf(community);
}

/** The admin role may have passed on since the invite */
function invitedTo(ctx: ServiceCtx, token: string): { inviteId: string; community: Community } {
  const invite = findOpenCommunityInvite(ctx, token);
  const community = invite && findCommunity(ctx, invite.communityId);
  if (!community || community.list.admin !== ownPeerKeys(ctx).publicKey) {
    throw peerError("community_invite_invalid");
  }
  return { inviteId: invite!.id, community };
}

export function describeInvite(ctx: ServiceCtx, token: string): PeerInvite {
  const { list } = invitedTo(ctx, token).community;
  return { communityId: list.communityId, name: list.name, admin: list.admin, members: list.members };
}

/**
 * Calls the address back to verify the key, so nobody joins under another's or an unreachable address. Replaces
 * a previous server there (reinstalled without data)
 */
export async function acceptJoin(ctx: ServiceCtx, signer: { key: string; communityId: string }, { token, origin, name }: z.output<typeof peerJoinRequestSchema>): Promise<SignedMemberList[]> {
  const askedAt = Date.now();
  const { community } = invitedTo(ctx, token);
  if (community.id !== signer.communityId) {
    throw peerError("community_invite_invalid");
  }
  await ctx.communities.listsChecked(community.id);
  const info = await ctx.communities.transport.ask(origin, { path: "", quick: true }, peerInfoSchema).catch(() => null);
  if (info?.key !== signer.key) {
    throw peerError("address_not_reachable");
  }
  // The caller has given up; the invite would be spent on a server that does not know it is in
  if (Date.now() - askedAt > ctx.config.communities.timeout_seconds * 900) {
    throw peerError("server_unreachable");
  }
  // Read again: the list may have changed while the other server was called
  const { inviteId, community: current } = invitedTo(ctx, token);
  // Before the invite is used up
  assertNotPassingOn(ctx, current.id);
  const known = memberOf(current.list, signer.key);
  const others = current.list.members.filter((member) => member.key !== signer.key && member.origin !== origin);
  if (others.length >= maxCommunityMembers) {
    throw peerError("community_full");
  }
  if (signer.key === current.list.admin || !claimCommunityInvite(ctx, inviteId)) {
    throw peerError("community_invite_invalid");
  }
  const entry = { key: signer.key, origin, name, joinedAt: known?.joinedAt ?? new Date().toISOString() };
  const changed = changeList(ctx, current, { members: [...others, entry] });
  ctx.log.info("communities", `${name} joined the community ${current.list.name}`, { communityId: current.id, origin });
  if (current.list.members.length === 1) {
    // The first other server: from now on people here share their recipes too
    notifyCommunityJoined(ctx, changed);
  }
  return listsOf(changed);
}

/** Not awaited by the request */
export function tellMembers(ctx: ServiceCtx, communityId: string): void {
  void runLogged(ctx.log, { name: "Sending the member list of a community", area: "communities", run: () => distribute(ctx, communityId) });
}

export async function acceptLeave(ctx: ServiceCtx, { id }: Community, member: PeerMember): Promise<void> {
  await ctx.communities.listsChecked(id);
  const community = findCommunity(ctx, id);
  if (community?.list.admin !== ownPeerKeys(ctx).publicKey) {
    throw new CodedHttpException(403, "forbidden", "Only the admin server keeps the member list");
  }
  changeList(ctx, community, { members: community.list.members.filter(({ key }) => key !== member.key) });
  ctx.log.info("communities", `${member.name} left the community ${community.list.name}`, { communityId: community.id });
  tellMembers(ctx, community.id);
}
