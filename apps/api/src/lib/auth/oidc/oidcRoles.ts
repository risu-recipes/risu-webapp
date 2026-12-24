import type { Db } from "../../../db/connection";
import type { Logger } from "../../logging/logger";
import { eq } from "drizzle-orm";
import { user } from "../../../db/schema";
import { revokeInvitesOf } from "../../invites/invites";
import { otherActiveAdminExists } from "../account/accounts";
import { roleForGroups } from "./oidc";

/**
 * Makes the user's role follow the provider's groups when `admin_group` is set: in the group means admin,
 * not in it means user, whose open invites are revoked. The last admin is never demoted, so a wrong group setting cannot lock everybody out.
 */
export function syncAdminGroup(db: Db, log: Logger, userId: string, adminGroup: string, groups: string[] | undefined): void {
  const role = roleForGroups(adminGroup, groups);
  const current = db.select().from(user).where(eq(user.id, userId)).get();
  if (!role || !current || current.role === role) {
    return;
  }
  if (role === "user") {
    if (!otherActiveAdminExists(db, userId)) {
      log.warn("auth", "Not removing admin rights given by the provider's groups: this is the last admin", { userId, username: current.username, adminGroup });
      return;
    }
  }
  const revokedInvites = db.transaction((tx) => {
    tx.update(user).set({ role }).where(eq(user.id, userId)).run();
    return role === "user" ? revokeInvitesOf(tx, userId) : 0;
  });
  log.info("auth", "Role changed by the provider's groups", { userId, username: current.username, role, adminGroup, ...(revokedInvites > 0 ? { revokedInvites } : {}) });
}
