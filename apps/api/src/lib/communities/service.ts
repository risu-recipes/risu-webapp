import type { PeerMember, PeerRecipeEntry } from "@risu/shared/peer";
import type { NotifyCtx } from "../../context";
import type { PeerContact } from "./communities";
import type { PassingOn } from "./membership";
import type { TransportDeps } from "./transport";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { peerRecipes, peers } from "../../db/schema";
import { runLogged } from "../jobs/every";
import { findCommunity, inShared, listCommunities, listPeers, memberOf } from "./communities";
import { changeList, distribute, listsOf, refreshCommunity, sendLists } from "./membership";
import { ownEntries } from "./ownRecipes";
import { PeerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";
import { readPeerRecipes } from "./peerRecipes";
import { createSpacer } from "./spacer";
import { createPeerTransport } from "./transport";

const hourMs = 60 * 60 * 1000;
const checkEveryMs = hourMs;
/** "Something changed" goes out at most this often */
export const tellEveryMs = 60 * 1000;
/** Delay after the first change, so recipe and picture are one message */
const tellAfterMs = 5 * 1000;
/** A server that says "something changed" is read at most this often */
const readEveryMs = 60 * 1000;
/** Max age of our entries, for unannounced changes (renames, ended bans) */
const maxEntriesAgeMs = 60 * 1000;
/** Servers asked at the same time */
const parallel = 5;
/** A new joiner may not have stored the community yet */
const joinGraceMs = hourMs;

export interface CommunityServiceDeps extends TransportDeps {
  now?: () => Date;
  /** Act on changes without being called; tests turn it off */
  autoRun?: boolean;
}

/** Background sync of recipe lists; idle without a community */
export function createCommunityService(base: NotifyCtx, deps: CommunityServiceDeps = {}) {
  const now = deps.now ?? (() => new Date());
  const autoRun = deps.autoRun ?? true;
  const { db, log, config } = base;
  const transport = createPeerTransport(base, deps);
  const waiting = new Set<string>();
  let reading: Promise<void> | undefined;
  let telling: ReturnType<typeof setTimeout> | undefined;
  let lastTold = 0;
  let own: { at: number; entries: Map<string, PeerRecipeEntry> } | undefined;
  let checking: Promise<void> | undefined;
  let checks: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  let listsReady: Promise<void> = Promise.resolve();
  const runId = crypto.randomUUID();
  const passingOn = new Map<string, PassingOn>();
  /** Administered communities where nobody answered at start */
  const unanswered = new Set<string>();
  const ctx = { ...base, communities: { transport, syncSoon, runId, passingOn } };
  /** A chatty server must not keep this one busy */
  const heard = createSpacer(readEveryMs, (key) => syncSoon([key]));

  const isNew = ({ joinedAt }: Pick<PeerMember, "joinedAt">) => now().getTime() - Date.parse(joinedAt) < joinGraceMs;

  /**
   * Unknown there: either it missed our list and now caught up (true), or it left while the admin was away and
   * is removed
   */
  async function catchUp(key: string, communityId: string): Promise<boolean> {
    const known = findCommunity(ctx, communityId);
    const behind = known && memberOf(known.list, key);
    const answer = known && behind && (await sendLists(ctx, communityId, behind, listsOf(known)).then(() => "caughtUp", (error) => (error instanceof PeerError ? error.code : null)));
    if (answer === "caughtUp") {
      return true;
    }
    if (answer === "community_unknown") {
      await removeGoneMember(key, communityId);
    }
    return false;
  }

  async function removeGoneMember(key: string, communityId: string): Promise<void> {
    const community = findCommunity(ctx, communityId);
    const member = community && memberOf(community.list, key);
    if (!community || !member || community.list.admin !== ownPeerKeys(ctx).publicKey || passingOn.has(communityId) || isNew(member)) {
      return;
    }
    log.info("communities", `${member.name} left the community ${community.list.name}`, { communityId: community.id });
    changeList(ctx, community, { members: community.list.members.filter((other) => other.key !== key) });
    await distribute(ctx, community.id);
  }

  async function readFrom(peer: PeerContact): Promise<void> {
    try {
      await inShared(peer, (to) => readPeerRecipes(db, transport, to, now()), (communityId) => catchUp(peer.key, communityId));
    } catch (error) {
      if (!(error instanceof PeerError)) {
        throw error;
      }
      // Our own stop says nothing about the peer
      if (stopped) {
        return;
      }
      log.debug("communities", `${peer.name} could not be asked for its recipes`, { origin: peer.origin, reason: error.code });
      if (error.code === "community_unknown") {
        if (isNew(peer)) {
          return;
        }
        // It left everything; the admin has not removed it yet
        db.delete(peerRecipes).where(eq(peerRecipes.peerKey, peer.key)).run();
      }
      db.update(peers)
        .set({ needsUpdate: error.code === "server_needs_update", failingSince: sql`coalesce(${peers.failingSince}, ${now().getTime()})` })
        .where(eq(peers.key, peer.key))
        .run();
    }
  }

  /** A server queued again meanwhile is read again */
  async function readAll(): Promise<void> {
    while (waiting.size > 0) {
      const keys = [...waiting].slice(0, parallel);
      keys.forEach((key) => waiting.delete(key));
      const contacts = listPeers(ctx);
      keys.forEach((key) => heard.ran(key));
      await Promise.all(keys.flatMap((key) => contacts.get(key) ?? []).map((peer) => runLogged(log, { name: "Reading the recipes of another server", area: "communities", run: () => readFrom(peer) })));
    }
  }

  function readWaiting(): Promise<void> {
    reading ??= runLogged(log, { name: "Reading the recipes of other servers", area: "communities", run: readAll }).finally(() => {
      reading = undefined;
      // Queued between the last check and now
      if (autoRun && waiting.size > 0) {
        void readWaiting();
      }
    });
    return reading;
  }

  function syncSoon(keys: string[]): void {
    if (stopped) {
      return;
    }
    keys.forEach((key) => waiting.add(key));
    if (autoRun && keys.length > 0) {
      void readWaiting();
    }
  }

  function tellOthers(): Promise<void> {
    return runLogged(log, { name: "Telling other servers of a change", area: "communities", run: tellAll });
  }

  async function tellAll(): Promise<void> {
    clearTimeout(telling);
    telling = undefined;
    lastTold = now().getTime();
    const contacts = [...listPeers(ctx).values()];
    await Promise.all(contacts.map((peer) => inShared(peer, (to) => transport.ask(to, { method: "POST", path: "/changed", body: {} }, z.object({}))).catch(() => {})));
  }

  async function checkLists(): Promise<void> {
    await Promise.all(listCommunities(ctx).map((community) => refreshCommunity(ctx, community)));
  }

  /** Until someone answers, we cannot tell if this server was restored from backup */
  async function checkAfterStart(): Promise<void> {
    await Promise.all(listCommunities(ctx).map(async (community) => {
      if (!(await refreshCommunity(ctx, community)) && community.list.admin === ownPeerKeys(ctx).publicKey) {
        unanswered.add(community.id);
      }
    }));
  }

  /**
   * Retries once if nobody answered at start (network may not have been up), then proceeds: the others may be
   * gone
   */
  async function listsChecked(id: string): Promise<void> {
    await listsReady;
    const community = unanswered.has(id) ? findCommunity(ctx, id) : undefined;
    if (community) {
      await refreshCommunity(ctx, community);
      unanswered.delete(id);
    }
  }

  async function readEverybody(): Promise<void> {
    if (!stopped) {
      listPeers(ctx).forEach((_, key) => waiting.add(key));
      await readWaiting();
    }
  }

  /** Member lists first, as they say whom to ask */
  async function checkAll(): Promise<void> {
    await checkLists();
    await readEverybody();
  }

  const checkLogged = (run: () => Promise<void>) => runLogged(log, { name: "Checking the communities", area: "communities", run });

  return {
    transport,
    runId,
    passingOn,
    syncSoon,
    changedAt: (key: string): void => (autoRun ? heard.call(key) : syncSoon([key])),
    /** Before this, a restored server would sign changes to an old list */
    listsChecked,
    readWaiting,
    tellOthers,
    checkAll,

    /** Cached briefly: all members ask at once after a change */
    entries(): Map<string, PeerRecipeEntry> {
      const at = now().getTime();
      if (!own || at - own.at > maxEntriesAgeMs) {
        own = { at, entries: ownEntries(ctx) };
      }
      return own.entries;
    },

    /** Also call this when a recipe stops being public */
    recipesChanged(): void {
      own = undefined;
      if (autoRun && !stopped && telling === undefined && listPeers(ctx).size > 0) {
        const wait = Math.max(tellAfterMs, lastTold + tellEveryMs - now().getTime());
        telling = setTimeout(() => void tellOthers(), wait);
      }
    },

    start(): void {
      if (!config.communities.enabled) {
        return;
      }
      listsReady = checkLogged(checkAfterStart);
      checking = listsReady.then(() => checkLogged(readEverybody));
      // Tells those who could not reach us while off
      void tellOthers();
      checks = setInterval(() => {
        checking = checkLogged(checkAll);
      }, checkEveryMs);
    },

    /** Aborts requests so nothing writes after the database closes */
    async stop(): Promise<void> {
      stopped = true;
      clearInterval(checks);
      clearTimeout(telling);
      heard.stop();
      waiting.clear();
      transport.close();
      await Promise.all([reading, checking]);
    },
  };
}

export type CommunityService = ReturnType<typeof createCommunityService>;
