import type { LiveEvent, LiveEventPayloads, LiveEventType } from "@risu/shared/live";
import type { Logger } from "../logging/logger";
import { consoleLogger } from "../logging/logger";

export const maxTopicsPerConnection = 20;
/** Counts all tabs, devices and API keys of a user; a new connection over the limit ends the oldest */
export const maxConnectionsPerUser = 20;
export const defaultMaxConnections = 1000;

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
  sessionId?: string;
  keyId?: string;
}

export interface Subscriber {
  onEvent: (event: LiveEvent) => void;
  /** Hub shutdown or access change */
  onClose: () => void;
  owner?: LiveOwner;
}

/** One per server process */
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

  /** Closed at once, so later publishes miss them */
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
    /** True if full and ending the owner's oldest would not help */
    isFullFor(owner?: LiveOwner): boolean {
      return topicsOf.size >= total && !(owner && ownCount(owner.userId) >= perUser);
    },

    /** Returns unsubscribe */
    subscribe(topics: readonly string[], subscriber: Subscriber): () => void {
      const unique = [...new Set(topics)];
      if (unique.length > maxTopicsPerConnection) {
        throw new RangeError(`A connection can listen to at most ${maxTopicsPerConnection} topics`);
      }
      if (closed) {
        subscriber.onClose();
        return () => {};
      }
      // A Map keeps insertion order, so oldest first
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

    /** One failing listener does not stop the others */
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

    /** For users who left a household, were banned or deleted, or logged out everywhere */
    closeUser(userId: string): void {
      closeWhere((owner) => owner.userId === userId);
    },

    closeSession(sessionId: string): void {
      closeWhere((owner) => owner.sessionId === sessionId);
    },

    closeKey(keyId: string): void {
      closeWhere((owner) => owner.keyId === keyId);
    },

    /** Later subscriptions close at once */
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
