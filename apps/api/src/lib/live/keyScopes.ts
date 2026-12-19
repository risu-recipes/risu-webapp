import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { LiveEvent } from "@risu/shared/live";
import { hasScope } from "@risu/shared/apiKey";
import { householdResources, instanceTopic, liveResources, notificationsResource } from "@risu/shared/live";
import { mealPlanResource } from "@risu/shared/mealPlan";
import { shoppingListResource } from "@risu/shared/shopping";

/** The read scope a key needs to be told that a resource changed; a resource missing here never reaches a key */
const scopeOfResource: Record<string, ApiKeyScope> = {
  recipe: "recipes:read",
  collection: "recipes:read",
  [liveResources.categories]: "recipes:read",
  [liveResources.labels]: "recipes:read",
  [shoppingListResource]: "shopping_list:read",
  [mealPlanResource]: "meal_plan:read",
  [householdResources.household]: "household:read",
  [householdResources.membership]: "household:read",
  [householdResources.invites]: "household:read",
  [notificationsResource]: "notifications:read",
};

/** Whether a key with these scopes gets the event: only changes of resources it may read (the unread count needs `notifications:read`) */
export function keyMaySee(scopes: readonly ApiKeyScope[], event: LiveEvent): boolean {
  if (event.type !== "changed") {
    return true;
  }
  const scope = scopeOfResource[event.payload.resource];
  return scope !== undefined && hasScope(scopes, scope);
}

/**
 * The topics worth listening to for a key: the instance topic only carries categories and labels; the user and
 * household topics carry everything else, so they stay when the key may read any of it
 */
export function topicsForKey(scopes: readonly ApiKeyScope[], topics: readonly string[]): string[] {
  const readsAny = Object.values(scopeOfResource).some((scope) => hasScope(scopes, scope));
  return topics.filter((topic) => (topic === instanceTopic ? hasScope(scopes, "recipes:read") : readsAny));
}
