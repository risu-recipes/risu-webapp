import type { AppContext } from "../../context";
import { householdResources, householdTopic, userTopic } from "@risu/shared/live";

type Ctx = Pick<AppContext, "live">;

/**
 * Membership or settings of a household changed. Published to the household and to the people who joined or left,
 * whose own connections are not (or no longer) on the household topic: they reload and reconnect.
 */
export function publishHouseholdChanged(ctx: Ctx, householdId: string | null, userIds: string[] = []): void {
  const payload = { resource: householdResources.household };
  if (householdId) {
    ctx.live.hub.publish(householdTopic(householdId), "changed", payload);
  }
  for (const userId of new Set(userIds)) {
    ctx.live.hub.publish(userTopic(userId), "changed", payload);
  }
}

/** The received invites of a user changed */
export function publishInvitesChanged(ctx: Ctx, userId: string): void {
  ctx.live.hub.publish(userTopic(userId), "changed", { resource: householdResources.invites });
}
