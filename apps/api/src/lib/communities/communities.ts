import type { MemberList, PeerMember, SignedMemberList } from "@risu/shared/peer";
import type { DbConfigCtx, DbCtx } from "../../context";
import type { CommunityRow } from "../../db/schema";
import type { PeerTarget } from "./transport";
import { and, asc, eq, notInArray } from "drizzle-orm";
import { communities, peers, recipeSources } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { readMemberList } from "./memberList";
import { PeerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";

export interface Community {
  id: string;
  list: MemberList;
  signed: SignedMemberList;
  /** Admin handovers, oldest first */
  handovers: SignedMemberList[];
  /** Former members' keys: an offline one must still be able to learn it was removed */
  former: string[];
}

/** null for unreadable lists: one community must not take the server down */
function toCommunity(row: CommunityRow): Community | null {
  const list = readMemberList(row.list);
  return list && { id: row.id, list, signed: { list: row.list, signature: row.signature }, handovers: row.handovers, former: row.former };
}

/** Oldest first; empty when communities are off */
export function listCommunities({ db, config }: DbConfigCtx): Community[] {
  return config.communities.enabled ? db.select().from(communities).orderBy(asc(communities.createdAt), asc(communities.id)).all().flatMap((row) => toCommunity(row) ?? []) : [];
}

export function findCommunity({ db }: DbCtx, id: string): Community | undefined {
  const row = db.select().from(communities).where(eq(communities.id, id)).get();
  return (row && toCommunity(row)) ?? undefined;
}

/** 404 if this server is not in it */
export function communityOrThrow(ctx: DbCtx, id: string): Community {
  const community = findCommunity(ctx, id);
  if (!community) {
    throw new CodedHttpException(404, "not_found", "Community not found");
  }
  return community;
}

export const memberOf = (list: MemberList, key: string): PeerMember | undefined => list.members.find((member) => member.key === key);

export const othersIn = (ctx: DbCtx, list: MemberList): PeerMember[] => list.members.filter((member) => member.key !== ownPeerKeys(ctx).publicKey);

/** Communities oldest first; each lists an address that may be outdated */
export interface PeerContact extends PeerMember {
  shared: Pick<PeerTarget, "communityId" | "origin">[];
}

/**
 * Tries each shared community: it may have left some or moved. `onUnknown` returns whether to retry one that
 * does not know us. Throws PeerError if all fail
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
      // "Not a member" must be certain, so unreachable wins
      failure = failure?.code === "server_unreachable" ? failure : error;
    }
  }
  throw failure ?? new Error("A contact without a community");
}

/** Each other server once, however many communities are shared */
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

/** As far as this server knows */
export const serversKnownTo = (ctx: DbConfigCtx, key: string): Set<string> => new Set(listCommunities(ctx).filter(({ list }) => memberOf(list, key)).flatMap(({ list }) => list.members.map((member) => member.key)));

export function serverNamesByKey(ctx: DbConfigCtx): Map<string, string> {
  const current = new Map(ctx.db.select({ key: peers.key, name: peers.name }).from(peers).all().map((row) => [row.key, row.name]));
  return new Map([...listPeers(ctx)].map(([key, peer]) => [key, current.get(key) ?? peer.name]));
}

/** Keeps `peers` rows in step with member lists, apart from recipe sources (recipes go with removed rows). Returns new keys */
export function settlePeers(ctx: DbConfigCtx): string[] {
  const keys = [...listPeers(ctx).keys()];
  return ctx.db.transaction((tx) => {
    tx.delete(peers).where(and(notInArray(peers.key, keys), notInArray(peers.key, tx.select({ key: recipeSources.key }).from(recipeSources)))).run();
    return keys.length === 0 ? [] : tx.insert(peers).values(keys.map((key) => ({ key }))).onConflictDoNothing().returning({ key: peers.key }).all().map((row) => row.key);
  });
}
