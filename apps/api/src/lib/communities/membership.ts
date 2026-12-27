import type { MemberList, PeerMember, SignedMemberList } from "@risu/shared/peer";
import type { NotifyCtx } from "../../context";
import type { Community } from "./communities";
import type { PeerTransport } from "./transport";
import { maxHandovers, memberListSchema, peerInfoSchema, peerListsSchema } from "@risu/shared/peer";
import { eq } from "drizzle-orm";
import { communities } from "../../db/schema";
import { appOrigin } from "../config/appUrl";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { communityOrThrow, findCommunity, memberOf, othersIn, settlePeers } from "./communities";
import { acceptMemberList, isFromFuture, nextRevision, signMemberList } from "./memberList";
import { PeerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";

export interface PassingOn {
  to: PeerMember;
  lists: SignedMemberList[];
  /** Set when the new admin's answer was lost (it may have the role); null while asking */
  failedAt: number | null;
}

/** How long the list stays locked after a lost answer from a new admin that stays silent */
const maxUnsureMs = 60 * 60 * 1000;
const maxFormer = 200;

export type MembershipCtx = NotifyCtx & {
  communities: {
    transport: PeerTransport;
    syncSoon: (keys: string[]) => void;
    /** Identifies this server start, see `peerInfoSchema` */
    runId: string;
    /** By community: another list signed meanwhile would make two admins */
    passingOn: Map<string, PassingOn>;
  };
};

/** All a lagging server needs to reach the current list */
export const listsOf = ({ handovers, signed }: Community): SignedMemberList[] => [...handovers.filter(({ signature }) => signature !== signed.signature), signed];

/** Drop gone peers, fetch new ones' recipes */
export function membersChanged(ctx: MembershipCtx): void {
  ctx.communities.syncSoon(settlePeers(ctx));
}

export function dropCommunity(ctx: MembershipCtx, id: string): void {
  ctx.db.delete(communities).where(eq(communities.id, id)).run();
  membersChanged(ctx);
}

function store(ctx: MembershipCtx, current: Community, next: MemberList, signed: SignedMemberList): void {
  // The handover list is the only proof the new admin is one
  const handovers = next.admin === current.list.admin ? current.handovers : [...current.handovers, signed].slice(-maxHandovers);
  const keys = new Set(next.members.map(({ key }) => key));
  const former = [...new Set([...current.former, ...current.list.members.map(({ key }) => key)])].filter((key) => !keys.has(key)).slice(-maxFormer);
  ctx.db.update(communities).set({ ...signed, handovers, former }).where(eq(communities.id, current.id)).run();
}

/** Applies newer lists signed by the known admin. True if this server became admin */
export function applyLists(ctx: MembershipCtx, communityId: string, lists: SignedMemberList[]): { becameAdmin: boolean } {
  const self = ownPeerKeys(ctx).publicKey;
  const before = findCommunity(ctx, communityId);
  let current = before;
  for (const signed of lists) {
    const next = current && acceptMemberList(current.list, signed);
    if (!current || !next) {
      continue;
    }
    if (!memberOf(next, self)) {
      ctx.log.info("communities", `This server is no longer in the community ${next.name}`, { communityId });
      dropCommunity(ctx, communityId);
      return { becameAdmin: false };
    }
    store(ctx, current, next, signed);
    current = findCommunity(ctx, communityId);
  }
  if (!before || !current || current.list.revision === before.list.revision) {
    return { becameAdmin: false };
  }
  membersChanged(ctx);
  return { becameAdmin: current.list.admin === self && before.list.admin !== self };
}

/** Also applies the lists the member answers with. Throws a PeerError */
export async function sendLists(ctx: MembershipCtx, communityId: string, member: PeerMember, lists: SignedMemberList[]): Promise<void> {
  const answer = await ctx.communities.transport.ask({ ...member, communityId }, { method: "POST", path: "/members", body: { lists } }, peerListsSchema);
  applyLists(ctx, communityId, answer.lists);
}

/** Also sends to removed `alsoTo`; unreachable ones ask later (`refreshCommunity`) */
export async function distribute(ctx: MembershipCtx, communityId: string, alsoTo: PeerMember[] = []): Promise<void> {
  const community = findCommunity(ctx, communityId);
  if (!community) {
    return;
  }
  const lists = listsOf(community);
  await Promise.all([...othersIn(ctx, community.list), ...alsoTo].map((member) => sendLists(ctx, communityId, member, lists).catch(() => {})));
}

/** Stores nothing; throws for an unreadable list */
export function signNext(ctx: MembershipCtx, list: MemberList, now = new Date()): { list: MemberList; signed: SignedMemberList } {
  const next = memberListSchema.parse({ ...list, revision: nextRevision(list, now) });
  return { list: next, signed: signMemberList(ownPeerKeys(ctx), next) };
}

export function assertNotPassingOn(ctx: MembershipCtx, id: string): void {
  if (ctx.communities.passingOn.has(id)) {
    throw new CodedHttpException(409, "community_admin_changing", "The admin role of the community is just being passed on, try again in a moment");
  }
}

/** Asks the new admin again after a lost answer; 409 while silent. After an hour of silence the role stays here */
export async function settlePassingOn(ctx: MembershipCtx, id: string): Promise<void> {
  const { passingOn } = ctx.communities;
  const open = passingOn.get(id);
  if (!open?.failedAt) {
    return;
  }
  try {
    await sendLists(ctx, id, open.to, open.lists);
  } catch (error) {
    const isOut = error instanceof PeerError && error.code === "community_unknown";
    if (!isOut && Date.now() - open.failedAt < maxUnsureMs) {
      throw new CodedHttpException(409, "community_admin_changing", `${open.to.name} stopped answering while it was getting the admin role. Try again when it is back, or in an hour`);
    }
  }
  // Unless another pass-on already started
  if (passingOn.get(id) === open) {
    passingOn.delete(id);
  }
}

/** Signs and stores; the caller calls `distribute` */
export function changeList(ctx: MembershipCtx, community: Community, change: Pick<MemberList, "members">): Community {
  assertNotPassingOn(ctx, community.id);
  const { list, signed } = signNext(ctx, { ...community.list, ...change });
  store(ctx, community, list, signed);
  membersChanged(ctx);
  return communityOrThrow(ctx, community.id);
}

export const ownEntry = (ctx: MembershipCtx, joinedAt: Date): PeerMember => ({
  key: ownPeerKeys(ctx).publicKey,
  origin: appOrigin(ctx.config),
  name: readSettings(ctx).instanceName.slice(0, 100),
  joinedAt: joinedAt.toISOString(),
});

/** A copy of the data (same key) must not take over the real server's address */
async function hasMoved(ctx: MembershipCtx, from: string, to: string): Promise<boolean> {
  const { transport, runId } = ctx.communities;
  const [before, after] = await Promise.all([from, to].map((origin) => transport.ask(origin, { path: "" }, peerInfoSchema).catch(() => null)));
  const { publicKey } = ownPeerKeys(ctx);
  if (before?.key === publicKey && before.run !== runId) {
    ctx.log.warn("communities", `Another server with the same data answers at ${from}. The communities keep that address`, { origin: to });
    return false;
  }
  if (after?.key !== publicKey) {
    ctx.log.warn("communities", `This server does not answer at its new address ${to}. The communities keep the old one`, { origin: from });
    return false;
  }
  return true;
}

/** Only the admin can publish its own new address */
async function refreshOwnEntry(ctx: MembershipCtx, communityId: string): Promise<void> {
  const self = ownPeerKeys(ctx).publicKey;
  const administered = () => {
    const community = findCommunity(ctx, communityId);
    return community?.list.admin === self && !ctx.communities.passingOn.has(communityId) ? community : undefined;
  };
  const list = administered()?.list;
  const own = list && memberOf(list, self);
  const entry = own && ownEntry(ctx, new Date(own.joinedAt));
  // A future-dated list (wrong clock) must be replaced, others wait for it
  if (!entry || (entry.origin === own.origin && entry.name === own.name && !isFromFuture(list)) || (entry.origin !== own.origin && !(await hasMoved(ctx, own.origin, entry.origin)))) {
    return;
  }
  // Read again, as asking took a moment
  const community = administered();
  if (community) {
    changeList(ctx, community, { members: community.list.members.map((member) => (member.key === self ? entry : member)) });
    await distribute(ctx, communityId);
  }
}

/** True if it answered */
async function askLists(ctx: MembershipCtx, communityId: string, member: PeerMember): Promise<boolean> {
  const answer = await ctx.communities.transport.ask({ ...member, communityId }, { path: "/members" }, peerListsSchema).catch(() => null);
  if (answer && applyLists(ctx, communityId, answer.lists).becameAdmin) {
    await distribute(ctx, communityId);
  }
  return answer !== null;
}

/**
 * Asks the admin, else everyone; the admin asks all too (it may have been restored from backup). True if anyone
 * who could know answered
 */
export async function refreshCommunity(ctx: MembershipCtx, { id, list }: Community): Promise<boolean> {
  await settlePassingOn(ctx, id).catch(() => {});
  const others = othersIn(ctx, list);
  const admin = others.find(({ key }) => key === list.admin);
  let hasAnswer = others.length === 0 || (admin !== undefined && (await askLists(ctx, id, admin)));
  if (!hasAnswer) {
    hasAnswer = (await Promise.all(others.filter((member) => member !== admin).map((member) => askLists(ctx, id, member)))).includes(true);
  }
  await refreshOwnEntry(ctx, id);
  return hasAnswer;
}
