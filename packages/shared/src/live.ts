/**
 * Says what to load again. `household` covers settings, roles, members and the manager's time zone.
 * `householdMembership` goes to people who joined or left: they reload everything of the household and reconnect.
 */
export type LiveResource =
  "recipe" |
  "collection" |
  "categories" |
  "labels" |
  "shoppingList" |
  "mealPlan" |
  "household" |
  "householdMembership" |
  "householdInvites" |
  "notifications";

export interface LiveEventPayloads {
  /**
   * `restoredAt` is when a backup last replaced the database; anything a client loaded before that is out of
   * date
   */
  hello: { topics: string[]; version: string; restoredAt: string | null };
  changed: {
    resource: LiveResource;
    id?: string;
    /** Version of the data, when it has one; clients ignore one older than theirs */
    version?: number;
    /** For `notifications`: the unread count, so the badge needs no reload */
    unread?: number;
    /** For a `recipe`: it was deleted */
    deleted?: boolean;
    /** For a `recipe` event without an `id` (many changed at once): the ones that were deleted */
    deletedIds?: string[];
  };
  /** Lets clients notice silently dead connections */
  ping: Record<string, never>;
}

export type LiveEventType = keyof LiveEventPayloads;

export const liveEventTypes = ["hello", "changed", "ping"] as const satisfies readonly LiveEventType[];

export type LiveEvent = {
  [T in LiveEventType]: { id: string; topic: string; type: T; payload: LiveEventPayloads[T] };
}[LiveEventType];

export type LiveEventOf<T extends LiveEventType> = Extract<LiveEvent, { type: T }>;

/** Open to anyone; the default when nothing says who may see what, as in tests */
export const publicTopic = "public";
/** Every signed-in connection: instance-wide data */
export const instanceTopic = "instance";
export const householdTopic = (householdId: string) => `household:${householdId}`;
export const userTopic = (userId: string) => `user:${userId}`;

/** Null for unknown events */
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
