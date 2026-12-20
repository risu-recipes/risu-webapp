import type { LiveEvent, LiveEventPayloads, LiveEventType } from "@risu/shared/live";
import type { Logger } from "../logging/logger";
import { consoleLogger } from "../logging/logger";

export const maxTopicsPerConnection = 20;
/** Open connections one user may have (all tabs, devices and API keys together); a new one over it ends the oldest */
export const maxConnectionsPerUser = 20;
export const defaultMaxConnections = 1000;

/** The server as a whole has no room for another connection */
export class LiveCapacityError extends Error {
  constructor() {
    super("Too many live connections");
  }
}

export interface HubLimits {
  perUser: number;
  total: number;
}

/** Who a connection belongs to, so it can be ended when that person's access changes */
export interface LiveOwner {
  userId: string;
  /** Set for connections signed in with a session */
  sessionId?: string;
  /** Set for connections made with an API key */
  keyId?: string;
}

export interface Subscriber {
  onEvent: (event: LiveEvent) => void;
  /** The hub shuts down, or the owner's access changed; the connection should end */
  onClose: () => void;
  owner?: LiveOwner;
}

/** In-process pub/sub by topic. One instance per server process. */
export function createHub(log: Logger = consoleLogger, limits: Partial<HubLimits> = {}) {
  const perUser = limits.perUser ?? maxConnectionsPerUser;
  const total = limits.total ?? defaultMaxConnections;
  const subscribersByTopic = new Map<string, Set<Subscriber>>();
  const topicsOf = new Map<Subscriber, string[]>();
  let counter = 0;
  let closed = false;

  function remove(subscriber: Subscriber): void {
    for (const topic of topicsOf.get(subscriber) ?? []) {
      const set = subscribersByTopic.get(topic);
      set?.delete(subscriber);
      if (set?.size === 0) {
        subscribersByTopic.delete(topic);
      }
    }
    topicsOf.delete(subscriber);
  }

  /** Ends the matching connections right away, so nothing published afterwards reaches them */
  function closeWhere(matches: (owner: LiveOwner) => boolean): void {
    for (const subscriber of [...topicsOf.keys()]) {
      if (subscriber.owner && matches(subscriber.owner)) {
        remove(subscriber);
        subscriber.onClose();
      }
    }
  }

  function ownCount(userId: string): number {
    let count = 0;
    for (const subscriber of topicsOf.keys()) {
      if (subscriber.owner?.userId === userId) {
        count += 1;
      }
    }
    return count;
  }

  return {
    /** Whether a connection of this owner would be refused: the server is full and ending the owner's oldest would not make room */
    isFullFor(owner?: LiveOwner): boolean {
      return topicsOf.size >= total && !(owner && ownCount(owner.userId) >= perUser);
    },

    /** Listens to the topics until the returned function is called */
    subscribe(topics: readonly string[], subscriber: Subscriber): () => void {
      const unique = [...new Set(topics)];
      if (unique.length > maxTopicsPerConnection) {
        throw new RangeError(`A connection can listen to at most ${maxTopicsPerConnection} topics`);
      }
      if (closed) {
        subscriber.onClose();
        return () => {};
      }
      // Oldest first: a Map keeps the order its keys were added in
      const userId = subscriber.owner?.userId;
      if (userId !== undefined) {
        const own = [...topicsOf.keys()].filter((other) => other.owner?.userId === userId);
        for (const oldest of own.slice(0, Math.max(0, own.length - perUser + 1))) {
          remove(oldest);
          oldest.onClose();
        }
      }
      if (topicsOf.size >= total) {
        throw new LiveCapacityError();
      }
      topicsOf.set(subscriber, unique);
      for (const topic of unique) {
        const set = subscribersByTopic.get(topic) ?? new Set();
        set.add(subscriber);
        subscribersByTopic.set(topic, set);
      }
      return () => remove(subscriber);
    },

    /** Sends an event to everyone listening to the topic; one failing listener does not stop the others */
    publish<T extends LiveEventType>(topic: string, type: T, payload: LiveEventPayloads[T]): LiveEvent {
      counter += 1;
      const event = { id: String(counter), topic, type, payload } as LiveEvent;
      for (const subscriber of [...(subscribersByTopic.get(topic) ?? [])]) {
        try {
          subscriber.onEvent(event);
        } catch (error) {
          log.error("live", "A live listener failed", { topic, type, error });
        }
      }
      return event;
    },

    /** Ends every connection of a user (sessions and keys): they left a household, were banned or deleted, or logged out everywhere */
    closeUser(userId: string): void {
      closeWhere((owner) => owner.userId === userId);
    },

    /** Ends the connections of a session that was signed out or revoked */
    closeSession(sessionId: string): void {
      closeWhere((owner) => owner.sessionId === sessionId);
    },

    /** Ends the connections of an API key that was revoked */
    closeKey(keyId: string): void {
      closeWhere((owner) => owner.keyId === keyId);
    },

    /** Ends every connection; later subscriptions are closed right away */
    close(): void {
      closed = true;
      const all = [...topicsOf.keys()];
      topicsOf.clear();
      subscribersByTopic.clear();
      for (const subscriber of all) {
        subscriber.onClose();
      }
    },

    get connectionCount(): number {
      return topicsOf.size;
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
