import type { NotifyCtx } from "../../context";
import { eq } from "drizzle-orm";
import { invites } from "../../db/schema";
import { notify } from "../notifications/notify";
import { shownNameOf } from "../users/owners";

/** The admin who created an instance invite hears that the new account exists */
export function notifyInstanceInviteAccepted(ctx: NotifyCtx, inviteId: string, userId: string): void {
  const invite = ctx.db.select({ createdBy: invites.createdBy }).from(invites).where(eq(invites.id, inviteId)).get();
  if (invite) {
    notify(ctx, [invite.createdBy], "invite_accepted", { via: "instance", userName: shownNameOf(ctx.db, userId) });
  }
}
