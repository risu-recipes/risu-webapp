import type { ServiceCtx } from "../../context";
import { tellDevices } from "../live/tellDevices";

/** People who joined or left (`userIds`) also get an event on their own topic, so they reconnect and reload */
export function publishHouseholdChanged(ctx: ServiceCtx, householdId: string | null, userIds: string[] = []): void {
  tellDevices(ctx, { householdId }, { resource: "household" });
  tellDevices(ctx, { userIds }, { resource: "householdMembership" });
}

export function publishInvitesChanged(ctx: ServiceCtx, userId: string): void {
  tellDevices(ctx, { userIds: [userId] }, { resource: "householdInvites" });
}
