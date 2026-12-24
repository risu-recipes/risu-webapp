import type { ServiceCtx } from "../../context";
import { householdResources, householdTopic, userTopic } from "@risu/shared/live";

/**
 * Settings, roles or members of a household or its manager's time zone changed: the household's members reload it and the plan. The people who
 * joined or left (`userIds`) also get a membership event on their own topic, as their connections are not (or no
 * longer) on the household topic: they reconnect and start their shopping list over.
 */
export function publishHouseholdChanged(ctx: ServiceCtx, householdId: string | null, userIds: string[] = []): void {
  if (householdId) {
    ctx.live.hub.publish(householdTopic(householdId), "changed", { resource: householdResources.household });
  }
  for (const userId of new Set(userIds)) {
    ctx.live.hub.publish(userTopic(userId), "changed", { resource: householdResources.membership });
  }
}

/** The received invites of a user changed */
export function publishInvitesChanged(ctx: ServiceCtx, userId: string): void {
  ctx.live.hub.publish(userTopic(userId), "changed", { resource: householdResources.invites });
}
