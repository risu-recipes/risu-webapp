import type { ServiceCtx } from "../../context";
import { tellDevices } from "../live/tellDevices";

/**
 * Settings, roles or members of a household or its manager's time zone changed: the household's members reload it and the plan. The people who
 * joined or left (`userIds`) also get a membership event on their own topic, as their connections are not (or no
 * longer) on the household topic: they reconnect and start their shopping list over.
 */
export function publishHouseholdChanged(ctx: ServiceCtx, householdId: string | null, userIds: string[] = []): void {
  tellDevices(ctx, { householdId }, { resource: "household" });
  tellDevices(ctx, { userIds }, { resource: "householdMembership" });
}

/** The received invites of a user changed */
export function publishInvitesChanged(ctx: ServiceCtx, userId: string): void {
  tellDevices(ctx, { userIds: [userId] }, { resource: "householdInvites" });
}
