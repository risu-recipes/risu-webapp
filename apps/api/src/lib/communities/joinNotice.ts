import type { NotifyCtx } from "../../context";
import type { Community } from "./communities";
import { user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/account/deletedUser";
import { notify } from "../notifications/notify";

/** Everybody here learns once that their public recipes are now seen on other servers too */
export function notifyCommunityJoined(ctx: NotifyCtx, { id, list }: Community): void {
  const users = ctx.db.select({ id: userTable.id }).from(userTable).where(isRealUser).all();
  notify(ctx, users.map((user) => user.id), "community_joined", { communityId: id, communityName: list.name, otherServers: list.members.length - 1 });
}
