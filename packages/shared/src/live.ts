/**
 * What a `changed` event says to load again. A name missing here does not compile, on either side.
 *
 * `household` means its settings, roles or members, or its manager's time zone: the client reloads the household and the
 * meal plan. Topics are chosen when a connection opens, so `householdMembership` goes to the user topic of the people who
 * joined or left: their client reloads everything that depends on the household, empties the shopping list and
 * reconnects. `householdInvites` only means the list of received invites changed.
 */
export type LiveResource = "recipe" | "collection" | "categories" | "labels" | "shoppingList" | "mealPlan" | "household" | "householdMembership" | "householdInvites" | "notifications";

// Events pushed to open devices over the live channel (GET /api/v1/live); extend the payload map for new types
export interface LiveEventPayloads {
  /**
   * First event of every connection: the topics it listens to, which build of the app the server runs, and when its
   * database was last replaced by a backup (what a client loaded before that is from another state)
   */
  hello: { topics: string[]; version: string; restoredAt: string | null };
  /** Shared data changed; the client should reload `resource` */
  changed: { resource: LiveResource; id?: string; /** Of the data, when it has one: older than what the client holds can be ignored */ version?: number; /** For `notifications`: the user's unread count, so the badge needs no reload */ unread?: number; /** For a `recipe`: it was deleted */ deleted?: boolean; /** For a `recipe` without an `id` (many changed at once): the ones that were deleted */ deletedIds?: string[] };
  /** Sent regularly, so a client notices a connection that died without an error */
  ping: Record<string, never>;
}

export type LiveEventType = keyof LiveEventPayloads;

export const liveEventTypes = ["hello", "changed", "ping"] as const satisfies readonly LiveEventType[];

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
