import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { LiveEvent, LiveResource } from "@risu/shared/live";
import { hasScope } from "@risu/shared/apiKey";
import { instanceTopic } from "@risu/shared/live";

/** The read scope a key needs to be told that a resource changed */
const scopeOfResource: Record<LiveResource, ApiKeyScope> = {
  recipe: "recipes:read",
  collection: "recipes:read",
  categories: "recipes:read",
  labels: "recipes:read",
  shoppingList: "shopping_list:read",
  mealPlan: "meal_plan:read",
  household: "household:read",
  householdMembership: "household:read",
  householdInvites: "household:read",
  notifications: "notifications:read",
};

/** Whether a key with these scopes gets the event: only changes of resources it may read (the unread count needs `notifications:read`) */
export function keyMaySee(scopes: readonly ApiKeyScope[], event: LiveEvent): boolean {
  if (event.type !== "changed") {
    return true;
  }
  return hasScope(scopes, scopeOfResource[event.payload.resource]);
}

/**
 * The topics worth listening to for a key: the instance topic only carries categories and labels; the user and
 * household topics carry everything else, so they stay when the key may read any of it
 */
export function topicsForKey(scopes: readonly ApiKeyScope[], topics: readonly string[]): string[] {
  const readsAny = Object.values(scopeOfResource).some((scope) => hasScope(scopes, scope));
  return topics.filter((topic) => (topic === instanceTopic ? hasScope(scopes, "recipes:read") : readsAny));
}
