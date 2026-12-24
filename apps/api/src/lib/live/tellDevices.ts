import type { LiveEventPayloads } from "@risu/shared/live";
import type { NotifyCtx } from "../../context";
import { householdTopic, userTopic } from "@risu/shared/live";

/** Tells the open devices of these users, and of everyone in the household if there is one, to load something again */
export function tellDevices(ctx: Pick<NotifyCtx, "live">, to: { userIds?: string[]; householdId?: string | null }, changed: LiveEventPayloads["changed"]): void {
  for (const userId of new Set(to.userIds)) {
    ctx.live.hub.publish(userTopic(userId), "changed", changed);
  }
  if (to.householdId) {
    ctx.live.hub.publish(householdTopic(to.householdId), "changed", changed);
  }
}
