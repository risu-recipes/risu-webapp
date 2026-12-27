import type { UsernameAvailability } from "@risu/shared/username";
import type { Db } from "../../db/connection";
import { maxUsernameLength, normalizeUsername, reservedUsernames, usernameFromName, usernameIssue } from "@risu/shared/username";
import { and, eq, ne } from "drizzle-orm";
import { user as userTable } from "../../db/schema";

/** `username` must be normalized */
export function isUsernameTaken(db: Db, username: string, exceptUserId?: string): boolean {
  const where = exceptUserId ? and(eq(userTable.username, username), ne(userTable.id, exceptUserId)) : eq(userTable.username, username);
  return db.select({ id: userTable.id }).from(userTable).where(where).get() !== undefined;
}

/** Without `viewerId` it checks for a new account */
export function usernameAvailability(db: Db, value: string, viewerId?: string): UsernameAvailability {
  const username = normalizeUsername(value);
  const issue = usernameIssue(username);
  if (issue) {
    return { username, available: false, reason: issue };
  }
  if (isUsernameTaken(db, username, viewerId)) {
    return { username, available: false, reason: "taken" };
  }
  return { username, available: true, reason: null };
}

/** From name, else email local part, else "user", numbered if taken or reserved. Must match the migration. */
export function generateUsername(db: Db, name: string, email: string): string {
  const base = usernameFromName(name) || usernameFromName(email.split("@")[0] ?? "") || "user";
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? "" : String(number);
    const candidate = base.slice(0, maxUsernameLength - suffix.length) + suffix;
    if (!reservedUsernames.includes(candidate) && !isUsernameTaken(db, candidate)) {
      return candidate;
    }
  }
}
