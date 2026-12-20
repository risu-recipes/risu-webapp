import type { NotifyCtx } from "../../context";
import { shownName } from "@risu/shared/user";
import { eq } from "drizzle-orm";
import { invites, user as userTable } from "../../db/schema";
import { notify } from "../notifications/notify";

/** The admin who created an instance invite hears that the new account exists */
export function notifyInstanceInviteAccepted(ctx: NotifyCtx, inviteId: string, userId: string): void {
  const invite = ctx.db.select({ createdBy: invites.createdBy }).from(invites).where(eq(invites.id, inviteId)).get();
  const joined = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, userId)).get();
  if (invite && joined) {
    notify(ctx, [invite.createdBy], "invite_accepted", { via: "instance", userName: shownName(joined) });
  }
}
