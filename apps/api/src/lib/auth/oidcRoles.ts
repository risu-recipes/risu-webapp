import type { Db } from "../../db/connection";
import type { Logger } from "../logging/logger";
import { and, eq, ne } from "drizzle-orm";
import { user } from "../../db/schema";
import { roleForGroups } from "./oidc";
import { isBanned } from "./permissions";

/**
 * Makes the user's role follow the provider's groups when `admin_group` is set: in the group means admin,
 * not in it means user. The last admin is never demoted, so a wrong group setting cannot lock everybody out.
 */
export function syncAdminGroup(db: Db, log: Logger, userId: string, adminGroup: string, groups: string[] | undefined): void {
  const role = roleForGroups(adminGroup, groups);
  const current = db.select().from(user).where(eq(user.id, userId)).get();
  if (!role || !current || current.role === role) {
    return;
  }
  if (role === "user") {
    const others = db.select().from(user).where(and(eq(user.role, "admin"), ne(user.id, userId))).all();
    if (!others.some((other) => !isBanned(other))) {
      log.warn("auth", "Not removing admin rights given by the provider's groups: this is the last admin", { userId, username: current.username, adminGroup });
      return;
    }
  }
  db.update(user).set({ role }).where(eq(user.id, userId)).run();
  log.info("auth", "Role changed by the provider's groups", { userId, username: current.username, role, adminGroup });
}
