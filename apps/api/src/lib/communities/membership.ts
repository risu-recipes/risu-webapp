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
  /** The last one passes the role on */
  lists: SignedMemberList[];
  /** When the answer of the new admin got lost: it may have the role. Null while it is being asked */
  failedAt: number | null;
}

/** So long the list cannot be changed after the answer of a new admin got lost and it does not answer any more */
const maxUnsureMs = 60 * 60 * 1000;
/** Of the keys of servers that were in a community */
const maxFormer = 200;

/** What the member lists need of the service: asking other servers, and reading the recipes of new ones */
export type MembershipCtx = NotifyCtx & {
  communities: {
    transport: PeerTransport;
    syncSoon: (keys: string[]) => void;
    /** Tells this start of the server from others, see `peerInfoSchema` */
    runId: string;
    /** By community, while its admin role is being passed on. Another list signed meanwhile would leave two admins */
    passingOn: Map<string, PassingOn>;
  };
};

/** Every list a server that missed some needs to follow to the current one */
export const listsOf = ({ handovers, signed }: Community): SignedMemberList[] => [...handovers.filter(({ signature }) => signature !== signed.signature), signed];

/** After any change of the lists: forget the servers that are gone and read the recipes of new ones */
export function membersChanged(ctx: MembershipCtx): void {
  ctx.communities.syncSoon(settlePeers(ctx));
}

/** This server is out: its communities, invites and what it knew of the others' recipes go */
export function dropCommunity(ctx: MembershipCtx, id: string): void {
  ctx.db.delete(communities).where(eq(communities.id, id)).run();
  membersChanged(ctx);
}

function store(ctx: MembershipCtx, current: Community, next: MemberList, signed: SignedMemberList): void {
  // The list that passes the role on is the only proof that the new admin is one
  const handovers = next.admin === current.list.admin ? current.handovers : [...current.handovers, signed].slice(-maxHandovers);
  const keys = new Set(next.members.map(({ key }) => key));
  const former = [...new Set([...current.former, ...current.list.members.map(({ key }) => key)])].filter((key) => !keys.has(key)).slice(-maxFormer);
  ctx.db.update(communities).set({ ...signed, handovers, former }).where(eq(communities.id, current.id)).run();
}

/** Takes the lists another server has, as far as they are newer and signed by the admin this one knows. Returns whether this server became the admin */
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

/** Sends this server's lists to one member and takes what it answers. Throws a PeerError */
export async function sendLists(ctx: MembershipCtx, communityId: string, member: PeerMember, lists: SignedMemberList[]): Promise<void> {
  const answer = await ctx.communities.transport.ask({ ...member, communityId }, { method: "POST", path: "/members", body: { lists } }, peerListsSchema);
  applyLists(ctx, communityId, answer.lists);
}

/** Sends the current list to everybody in it, and to `alsoTo` who is not in it any more. Who does not answer asks for it later (`refreshCommunity`) */
export async function distribute(ctx: MembershipCtx, communityId: string, alsoTo: PeerMember[] = []): Promise<void> {
  const community = findCommunity(ctx, communityId);
  if (!community) {
    return;
  }
  const lists = listsOf(community);
  await Promise.all([...othersIn(ctx, community.list), ...alsoTo].map((member) => sendLists(ctx, communityId, member, lists).catch(() => {})));
}

/** Signs a changed list as the admin. Nothing is stored yet; throws for a list that nobody could read */
export function signNext(ctx: MembershipCtx, list: MemberList, now = new Date()): { list: MemberList; signed: SignedMemberList } {
  const next = memberListSchema.parse({ ...list, revision: nextRevision(list, now) });
  return { list: next, signed: signMemberList(ownPeerKeys(ctx), next) };
}

/** 409 while the admin role is being passed on */
export function assertNotPassingOn(ctx: MembershipCtx, id: string): void {
  if (ctx.communities.passingOn.has(id)) {
    throw new CodedHttpException(409, "community_admin_changing", "The admin role of the community is just being passed on, try again in a moment");
  }
}

/**
 * After the answer of a new admin got lost: asks it again whether it has the role, and takes what it says. 409 while it
 * does not answer. When it does not for an hour, the role stays here.
 */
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
  // Unless somebody else was faster and already passes it on again
  if (passingOn.get(id) === open) {
    passingOn.delete(id);
  }
}

/** As the admin: signs the changed list and stores it. The caller sends it out with `distribute` */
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

/**
 * Whether the others may be told the new address of this server. Not when it only is a copy of the data, for a test on
 * another machine say: it has the same key, and would take the address away from the real one.
 */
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

/** The admin server keeps its own entry right: nobody else could tell the others that its address changed */
async function refreshOwnEntry(ctx: MembershipCtx, communityId: string): Promise<void> {
  const self = ownPeerKeys(ctx).publicKey;
  const administered = () => {
    const community = findCommunity(ctx, communityId);
    return community?.list.admin === self && !ctx.communities.passingOn.has(communityId) ? community : undefined;
  };
  const list = administered()?.list;
  const own = list && memberOf(list, self);
  const entry = own && ownEntry(ctx, new Date(own.joinedAt));
  // A list from the future was signed while the clock here was wrong, and the others wait for a right one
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

/** Asks one member for its lists and takes what is newer. Whether it answered */
async function askLists(ctx: MembershipCtx, communityId: string, member: PeerMember): Promise<boolean> {
  const answer = await ctx.communities.transport.ask({ ...member, communityId }, { path: "/members" }, peerListsSchema).catch(() => null);
  if (answer && applyLists(ctx, communityId, answer.lists).becameAdmin) {
    await distribute(ctx, communityId);
  }
  return answer !== null;
}

/**
 * Catches a list this server missed. The admin server knows it; without its answer all the others are asked, as any of
 * them may have it. The admin server asks them too: after it went back to a backup, they have what it signed since.
 * Returns whether anybody answered who could know.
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
