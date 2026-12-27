import type { AdminCommunities, AdminCommunity, CommunityAddress, CommunityMember, CommunityPreview, CreatedCommunityInvite } from "@risu/shared/community";
import type { MemberList, PeerInvite, PeerMember, SignedMemberList } from "@risu/shared/peer";
import type { ServiceCtx } from "../../context";
import type { Community } from "./communities";
import { inviteTokenSchema, peerInfoSchema, peerInviteSchema, peerListsSchema } from "@risu/shared/peer";
import { count } from "drizzle-orm";
import { communities, peerRecipes, peers } from "../../db/schema";
import { appOrigin } from "../config/appUrl";
import { CodedHttpException } from "../http/errors";
import { communityOrThrow, findCommunity, listCommunities, memberOf, othersIn } from "./communities";
import { createCommunityInvite, openCommunityInvites } from "./invites";
import { notifyCommunityJoined } from "./joinNotice";
import { openMemberList, withoutMember } from "./memberList";
import { assertNotPassingOn, changeList, distribute, dropCommunity, listsOf, membersChanged, ownEntry, refreshCommunity, sendLists, settlePassingOn, signNext } from "./membership";
import { peerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";

function toMembers(ctx: ServiceCtx, list: MemberList): CommunityMember[] {
  const self = ownPeerKeys(ctx).publicKey;
  const known = new Map(ctx.db.select().from(peers).all().map((row) => [row.key, row]));
  const counts = new Map(ctx.db.select({ key: peerRecipes.peerKey, value: count() }).from(peerRecipes).groupBy(peerRecipes.peerKey).all().map((row) => [row.key, row.value]));
  const toMember = (member: PeerMember): CommunityMember => {
    const isSelf = member.key === self;
    const peer = known.get(member.key);
    return {
      key: member.key,
      name: isSelf ? ownEntry(ctx, new Date(member.joinedAt)).name : peer?.name ?? member.name,
      origin: member.origin,
      joinedAt: member.joinedAt,
      isSelf,
      isAdmin: member.key === list.admin,
      recipeCount: isSelf ? ctx.communities.entries().size : peer?.syncedAt ? counts.get(member.key) ?? 0 : null,
      failingSince: peer?.failingSince?.toISOString() ?? null,
      needsUpdate: peer?.needsUpdate ?? false,
    };
  };
  return list.members.map(toMember).sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.joinedAt.localeCompare(b.joinedAt));
}

export function toAdminCommunity(ctx: ServiceCtx, { id, list }: Community): AdminCommunity {
  const isAdmin = list.admin === ownPeerKeys(ctx).publicKey;
  return { id, name: list.name, isAdmin, members: toMembers(ctx, list), invites: isAdmin ? openCommunityInvites(ctx, id) : [] };
}

export function adminCommunities(ctx: ServiceCtx): AdminCommunities {
  return { items: listCommunities(ctx).map((community) => toAdminCommunity(ctx, community)), origin: appOrigin(ctx.config) };
}

const needsHttps = (ctx: ServiceCtx) => appOrigin(ctx.config).startsWith("http:") && !ctx.config.communities.allow_insecure_targets;

/** Others refuse plain http on the internet */
function assertHttps(ctx: ServiceCtx): void {
  if (needsHttps(ctx)) {
    throw new CodedHttpException(409, "community_needs_https", "Communities need an address with https (server.public_url)");
  }
}

/** A guess: some networks cannot reach themselves although others can */
export async function checkAddress(ctx: ServiceCtx): Promise<CommunityAddress> {
  const origin = appOrigin(ctx.config);
  if (needsHttps(ctx)) {
    return { origin, status: "needs_https" };
  }
  const info = await ctx.communities.transport.ask(origin, { path: "" }, peerInfoSchema).catch(() => null);
  return { origin, status: info?.key === ownPeerKeys(ctx).publicKey ? "ok" : "unreachable" };
}

export function createCommunity(ctx: ServiceCtx, name: string, now = new Date()): AdminCommunity {
  assertHttps(ctx);
  const own = ownEntry(ctx, now);
  const id = crypto.randomUUID();
  const { signed } = signNext(ctx, { communityId: id, name, revision: 0, admin: own.key, members: [own] }, now);
  ctx.db.insert(communities).values({ id, ...signed, createdAt: now }).run();
  ctx.log.info("communities", `Created the community ${name}`, { communityId: id });
  return toAdminCommunity(ctx, communityOrThrow(ctx, id));
}

/** 403 unless this server is the admin */
function administered(ctx: ServiceCtx, id: string): Community {
  const community = communityOrThrow(ctx, id);
  if (community.list.admin !== ownPeerKeys(ctx).publicKey) {
    throw new CodedHttpException(403, "forbidden", "Only the admin server of the community can do this");
  }
  return community;
}

function otherMember(ctx: ServiceCtx, { list }: Community, key: string): PeerMember {
  const member = othersIn(ctx, list).find((other) => other.key === key);
  if (!member) {
    throw new CodedHttpException(404, "not_found", "Server not found");
  }
  return member;
}

export function inviteServer(ctx: ServiceCtx, id: string, label: string, createdBy: string): CreatedCommunityInvite {
  return createCommunityInvite(ctx, administered(ctx, id).id, label, createdBy);
}

const isInviteToken = (token: string) => inviteTokenSchema.safeParse(token).success;

function readInviteLink(link: string): { origin: string; token: string } {
  const url = URL.canParse(link) ? new URL(link) : null;
  const token = url?.pathname.match(/^\/community\/([\w-]+)\/?$/)?.[1];
  if (!url || !token || !isInviteToken(token)) {
    throw new CodedHttpException(409, "community_invite_invalid", "This is not an invite link of a community");
  }
  return { origin: url.origin, token };
}

function askInvite(ctx: ServiceCtx, { origin, token }: { origin: string; token: string }): Promise<PeerInvite> {
  return ctx.communities.transport.ask(origin, { method: "POST", path: "/invite", body: { token } }, peerInviteSchema);
}

/** So the admin sees who will see this server's recipes */
export async function previewCommunity(ctx: ServiceCtx, link: string): Promise<CommunityPreview> {
  const invite = await askInvite(ctx, readInviteLink(link));
  return { name: invite.name, servers: invite.members.map((member) => ({ name: member.name, origin: member.origin, isAdmin: member.key === invite.admin })) };
}

async function askToJoin(ctx: ServiceCtx, origin: string, invite: PeerInvite, token: string, own: PeerMember): Promise<{ list: MemberList } & Pick<Community, "signed" | "handovers">> {
  const { communityId, admin } = invite;
  const to = { key: admin, origin, communityId };
  const read = ({ lists }: { lists: SignedMemberList[] }) => {
    const signed = lists.at(-1)!;
    const list = openMemberList(signed, admin);
    const isIn = list?.admin === admin && list.communityId === communityId && memberOf(list, own.key)?.origin === own.origin;
    return isIn ? { list, signed, handovers: lists.slice(0, -1) } : null;
  };
  try {
    const joined = read(await ctx.communities.transport.ask(to, { method: "POST", path: "/join", body: { token, origin: own.origin, name: own.name } }, peerListsSchema));
    if (joined) {
      return joined;
    }
  } catch (error) {
    // The server may have let us in although its answer got lost; the invite is used up then
    const lists = await ctx.communities.transport.ask(to, { path: "/members" }, peerListsSchema).catch(() => null);
    const joined = lists && read(lists);
    if (joined) {
      return joined;
    }
    throw error;
  }
  throw peerError("server_needs_update");
}

export async function joinCommunity(ctx: ServiceCtx, link: string): Promise<AdminCommunity> {
  assertHttps(ctx);
  const { origin, token } = readInviteLink(link);
  const invite = await askInvite(ctx, { origin, token });
  const own = ownEntry(ctx, new Date());
  const id = invite.communityId;
  const known = findCommunity(ctx, id);
  if (known) {
    // This server may have been removed while it was offline and not know it yet
    await refreshCommunity(ctx, known);
  }
  // Inviting an existing member is how a new address spreads
  const before = findCommunity(ctx, id);
  if (invite.admin === own.key || (before && memberOf(before.list, own.key)?.origin === own.origin)) {
    throw new CodedHttpException(409, "already_in_community", "This server already is in the community");
  }
  // Another server must not take over a community by its id
  if (before && before.list.admin !== invite.admin) {
    throw peerError("community_invite_invalid");
  }
  const { list, signed, handovers } = await askToJoin(ctx, origin, invite, token, own);
  ctx.db.insert(communities).values({ id, ...signed, handovers }).onConflictDoUpdate({ target: communities.id, set: { ...signed, handovers } }).run();
  membersChanged(ctx);
  // Others may have asked for recipes before this server knew it was in
  ctx.communities.recipesChanged();
  ctx.log.info("communities", `Joined the community ${list.name}`, { communityId: id });
  const community = communityOrThrow(ctx, id);
  if (!before) {
    notifyCommunityJoined(ctx, community);
  }
  return toAdminCommunity(ctx, community);
}

/** Syncs the current list and admin first */
async function beforeChange(ctx: ServiceCtx, id: string): Promise<void> {
  await ctx.communities.listsChecked(id);
  await settlePassingOn(ctx, id);
}

export async function removeServer(ctx: ServiceCtx, id: string, key: string): Promise<AdminCommunity> {
  await beforeChange(ctx, id);
  const community = administered(ctx, id);
  const member = otherMember(ctx, community, key);
  const changed = changeList(ctx, community, { members: community.list.members.filter((other) => other.key !== key) });
  ctx.log.info("communities", `Removed ${member.name} from the community ${community.list.name}`, { communityId: id });
  await distribute(ctx, id, [member]);
  return toAdminCommunity(ctx, changed);
}

/**
 * The new admin must accept the list first, else nobody has the role; its answer is stored. No list changes
 * meanwhile, also while the answer is lost (`settlePassingOn`)
 */
async function passOn(ctx: ServiceCtx, id: string, key: string, change: (list: MemberList) => MemberList): Promise<void> {
  assertNotPassingOn(ctx, id);
  const before = administered(ctx, id);
  // Detects an offline one before anything changes, and catches up on missed lists
  await sendLists(ctx, id, otherMember(ctx, before, key), listsOf(before));
  assertNotPassingOn(ctx, id);
  const community = administered(ctx, id);
  const to = otherMember(ctx, community, key);
  const lists = [...listsOf(community), signNext(ctx, change(community.list)).signed];
  const { passingOn } = ctx.communities;
  passingOn.set(id, { to, lists, failedAt: null });
  try {
    await sendLists(ctx, id, to, lists);
    passingOn.delete(id);
  } catch (error) {
    passingOn.set(id, { to, lists, failedAt: Date.now() });
    throw error;
  }
  // Gone when the list left us out: that completes leaving
  if (findCommunity(ctx, id)?.list.admin === ownPeerKeys(ctx).publicKey) {
    throw peerError("server_unreachable");
  }
}

export async function makeServerAdmin(ctx: ServiceCtx, id: string, key: string): Promise<AdminCommunity> {
  await beforeChange(ctx, id);
  const { name } = otherMember(ctx, administered(ctx, id), key);
  await passOn(ctx, id, key, (list) => ({ ...list, admin: key }));
  const community = communityOrThrow(ctx, id);
  ctx.log.info("communities", `${name} is the admin of the community ${community.list.name} now`, { communityId: id });
  return toAdminCommunity(ctx, community);
}

/** An admin first passes the role to the oldest member, else nobody could invite */
export async function leaveCommunity(ctx: ServiceCtx, id: string): Promise<void> {
  const { list } = communityOrThrow(ctx, id);
  await beforeChange(ctx, id);
  const community = findCommunity(ctx, id);
  const self = ownPeerKeys(ctx).publicKey;
  const next = community && withoutMember(community.list, self);
  if (next && community.list.admin === self) {
    await passOn(ctx, id, next.admin, (current) => withoutMember(current, self)!);
  } else if (next) {
    // If the admin does not answer, it learns this the next time it asks
    const admin = memberOf(community.list, community.list.admin)!;
    await ctx.communities.transport.ask({ ...admin, communityId: id }, { method: "POST", path: "/leave", body: {} }, peerListsSchema.partial()).catch(() => {});
  }
  dropCommunity(ctx, id);
  ctx.log.info("communities", `Left the community ${list.name}`, { communityId: id });
}
