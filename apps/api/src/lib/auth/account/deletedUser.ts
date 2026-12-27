import type { Db, Reader } from "../../../db/connection";
import { deletedUserId, deletedUserName } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { count, ne } from "drizzle-orm";
import { user } from "../../../db/schema";

/**
 * Public recipes of deleted users move here. Created on demand (setup needs an empty user table), banned, no
 * login, not listed or counted
 */
export { deletedUserId };

const deletedUserEmail = "deleted-user@invalid";

/** Real accounts may not use the reserved `invalid` domain (RFC 2606) */
export function isReservedEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return domain === "invalid" || domain.endsWith(".invalid");
}

export function ensureDeletedUser(db: Db): string {
  db.insert(user)
    .values({
      id: deletedUserId,
      name: deletedUserName,
      username: deletedUsername,
      email: deletedUserEmail,
      role: "user",
      banned: true,
      banReason: "System account",
    })
    // Any other conflict (email, username) must fail, not return a missing id
    .onConflictDoNothing({ target: user.id })
    .run();
  return deletedUserId;
}

export const isRealUser = ne(user.id, deletedUserId);

export function realUserCount(db: Reader): number {
  return db.select({ value: count() }).from(user).where(isRealUser).get()?.value ?? 0;
}
