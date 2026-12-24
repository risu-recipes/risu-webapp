// Events pushed to open devices over the live channel (GET /api/v1/live); extend the payload map for new types
export interface LiveEventPayloads {
  /** First event of every connection: the topics this connection listens to */
  hello: { topics: string[] };
  /** Shared data changed; the client should reload `resource` (e.g. "shoppingList") */
  changed: { resource: string; id?: string; /** Of the data, when it has one: older than what the client holds can be ignored */ version?: number; /** For `notifications`: the user's unread count, so the badge needs no reload */ unread?: number; /** For a `recipe`: it was deleted */ deleted?: boolean };
}

export type LiveEventType = keyof LiveEventPayloads;

export const liveEventTypes = ["hello", "changed"] as const satisfies readonly LiveEventType[];

export type LiveEvent = {
  [T in LiveEventType]: { id: string; topic: string; type: T; payload: LiveEventPayloads[T] };
}[LiveEventType];

export type LiveEventOf<T extends LiveEventType> = Extract<LiveEvent, { type: T }>;

/** Topic anyone may listen to, also used for tests until auth decides who sees what */
export const publicTopic = "public";
/** Every signed-in connection listens to this one: categories, labels and other instance-wide data */
export const instanceTopic = "instance";
export const householdTopic = (householdId: string) => `household:${householdId}`;
export const userTopic = (userId: string) => `user:${userId}`;

/** `changed.resource` on the user topics of a collection's owner and savers when it or its recipes changed */
export const collectionResource = "collection";

/** `changed.resource` on the user topic when notifications were added, read or removed */
export const notificationsResource = "notifications";

/** Values of `changed.resource` for instance-wide data (published on `instanceTopic`) */
export const liveResources = { categories: "categories", labels: "labels" } as const;

/**
 * Values of `changed.resource` for households. `household` goes to the household's topic when its settings, roles, members
 * or its manager's time zone changed: the client reloads the household and the meal plan. Topics are chosen when a connection opens, so
 * `householdMembership` goes to the user topic of the people who joined or left: their client reloads everything that
 * depends on the household, empties the shopping list and reconnects. `householdInvites` only means the list of
 * received invites changed.
 */
export const householdResources = { household: "household", membership: "householdMembership", invites: "householdInvites" } as const;

/** Parses the `data` of a live message; null when it is not a known event */
export function parseLiveEvent(data: string): LiveEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const event = value as Partial<LiveEvent>;
  const known = (liveEventTypes as readonly string[]).includes(event.type as string);
  if (!known || typeof event.id !== "string" || typeof event.topic !== "string" || typeof event.payload !== "object" || event.payload === null) {
    return null;
  }
  return event as LiveEvent;
}
