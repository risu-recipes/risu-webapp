import type { MemberList, PeerMember, SignedMemberList } from "@risu/shared/peer";
import type { DbConfigCtx, DbCtx } from "../../context";
import type { CommunityRow } from "../../db/schema";
import type { PeerTarget } from "./transport";
import { asc, eq, notInArray } from "drizzle-orm";
import { communities, peers } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { readMemberList } from "./memberList";
import { PeerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";

/** A community this server is in, with its member list read */
export interface Community {
  id: string;
  list: MemberList;
  /** What the admin server signed last */
  signed: SignedMemberList;
  /** The lists that passed the admin role on, oldest first */
  handovers: SignedMemberList[];
  /** The keys of servers that were in it. They may ask for the list, as one that was offline has to find out that it is not in any more */
  former: string[];
}

/** Null for a list this version cannot read: one community must not take the whole server down */
function toCommunity(row: CommunityRow): Community | null {
  const list = readMemberList(row.list);
  return list && { id: row.id, list, signed: { list: row.list, signature: row.signature }, handovers: row.handovers, former: row.former };
}

/** Oldest first; none while communities are switched off */
export function listCommunities({ db, config }: DbConfigCtx): Community[] {
  return config.communities.enabled ? db.select().from(communities).orderBy(asc(communities.createdAt), asc(communities.id)).all().flatMap((row) => toCommunity(row) ?? []) : [];
}

export function findCommunity({ db }: DbCtx, id: string): Community | undefined {
  const row = db.select().from(communities).where(eq(communities.id, id)).get();
  return (row && toCommunity(row)) ?? undefined;
}

/** 404 when this server is not in it */
export function communityOrThrow(ctx: DbCtx, id: string): Community {
  const community = findCommunity(ctx, id);
  if (!community) {
    throw new CodedHttpException(404, "not_found", "Community not found");
  }
  return community;
}

export const memberOf = (list: MemberList, key: string): PeerMember | undefined => list.members.find((member) => member.key === key);

export const othersIn = (ctx: DbCtx, list: MemberList): PeerMember[] => list.members.filter((member) => member.key !== ownPeerKeys(ctx).publicKey);

/** Another server, and the communities to ask it in, oldest first. Each has the address its list names, which may be an old one */
export interface PeerContact extends PeerMember {
  shared: Pick<PeerTarget, "communityId" | "origin">[];
}

/**
 * Asks in the communities both servers are in, one after the other: the other one may have left some of them while the
 * list here still has it, or only one list has its new address. `onUnknown` hears where the other one does not know this
 * one, and says whether to ask there again. Throws a PeerError when all fail.
 */
export async function inShared<T>({ key, shared }: PeerContact, ask: (to: PeerTarget) => Promise<T>, onUnknown?: (communityId: string) => Promise<boolean>): Promise<T> {
  const silent = new Set<string>();
  let failure: PeerError | undefined;
  for (const { communityId, origin } of shared) {
    if (silent.has(origin)) {
      continue;
    }
    const to = { key, origin, communityId };
    try {
      return await ask(to).catch(async (error) => {
        if (error instanceof PeerError && error.code === "community_unknown" && (await onUnknown?.(communityId))) {
          return ask(to);
        }
        throw error;
      });
    } catch (error) {
      if (!(error instanceof PeerError) || (error.code !== "community_unknown" && error.code !== "server_unreachable")) {
        throw error;
      }
      if (error.code === "server_unreachable") {
        silent.add(origin);
      }
      // One that does not answer everywhere may still be in: that it left has to be certain
      failure = failure?.code === "server_unreachable" ? failure : error;
    }
  }
  throw failure ?? new Error("A contact without a community");
}

/** Every other server this one shares a community with, once each however many they share */
export function listPeers(ctx: DbConfigCtx): Map<string, PeerContact> {
  const found = new Map<string, PeerContact>();
  for (const { id, list } of listCommunities(ctx)) {
    for (const member of othersIn(ctx, list)) {
      const known = found.get(member.key);
      if (known) {
        known.shared.push({ communityId: id, origin: member.origin });
      } else {
        found.set(member.key, { ...member, shared: [{ communityId: id, origin: member.origin }] });
      }
    }
  }
  return found;
}

/** The keys of all servers a member shares a community with, as far as this one can know */
export const serversKnownTo = (ctx: DbConfigCtx, key: string): Set<string> => new Set(listCommunities(ctx).filter(({ list }) => memberOf(list, key)).flatMap(({ list }) => list.members.map((member) => member.key)));

/** What a server calls itself now, or was called when it joined */
export function serverNamesByKey(ctx: DbConfigCtx): Map<string, string> {
  const current = new Map(ctx.db.select({ key: peers.key, name: peers.name }).from(peers).all().map((row) => [row.key, row.name]));
  return new Map([...listPeers(ctx)].map(([key, peer]) => [key, current.get(key) ?? peer.name]));
}

/**
 * After a member list changed: a row for every server there is to ask now, and none for the others, whose recipes go
 * with it. Returns the new ones.
 */
export function settlePeers(ctx: DbConfigCtx): string[] {
  const keys = [...listPeers(ctx).keys()];
  return ctx.db.transaction((tx) => {
    tx.delete(peers).where(notInArray(peers.key, keys)).run();
    return keys.length === 0 ? [] : tx.insert(peers).values(keys.map((key) => ({ key }))).onConflictDoNothing().returning({ key: peers.key }).all().map((row) => row.key);
  });
}
