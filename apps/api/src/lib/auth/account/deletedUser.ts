import type { Db, Reader } from "../../../db/connection";
import { deletedUserId, deletedUserName } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { count, ne } from "drizzle-orm";
import { user } from "../../../db/schema";

/**
 * The reserved account that public recipes of deleted users move to, so they stay visible as by
 * "deleted user". It is created on demand (a fresh instance has no user, which the setup flow relies on),
 * has no login (no credential account, permanently banned) and is left out of every user list and count.
 */
export { deletedUserId };

const deletedUserEmail = "deleted-user@invalid";

/** Addresses under the reserved `invalid` domain (RFC 2606, the placeholder's) are refused for real accounts */
export function isReservedEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return domain === "invalid" || domain.endsWith(".invalid");
}

/** Creates the placeholder account if it does not exist yet and returns its id */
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
    // Only an existing placeholder is fine; any other conflict (its email or username) must fail rather than return a missing id
    .onConflictDoNothing({ target: user.id })
    .run();
  return deletedUserId;
}

/** For `where`: leaves the placeholder out when listing or counting users */
export const isRealUser = ne(user.id, deletedUserId);

/** How many accounts there are, without the placeholder */
export function realUserCount(db: Reader): number {
  return db.select({ value: count() }).from(user).where(isRealUser).get()?.value ?? 0;
}
