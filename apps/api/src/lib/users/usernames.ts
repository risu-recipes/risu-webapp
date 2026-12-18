import type { UsernameAvailability } from "@risu/shared/username";
import type { AppContext } from "../../context";
import { maxUsernameLength, normalizeUsername, reservedUsernames, usernameFromName, usernameIssue } from "@risu/shared/username";
import { and, eq, ne } from "drizzle-orm";
import { user as userTable } from "../../db/schema";

type Db = AppContext["db"];

/** Whether someone other than `exceptUserId` has the (normalized) username */
export function isUsernameTaken(db: Db, username: string, exceptUserId?: string): boolean {
  const where = exceptUserId ? and(eq(userTable.username, username), ne(userTable.id, exceptUserId)) : eq(userTable.username, username);
  return db.select({ id: userTable.id }).from(userTable).where(where).get() !== undefined;
}

/** Whether `value` could be the username of the viewer (or of a new account when there is none) */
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

/**
 * A free username for a new account that did not choose one (a provider login, the setup without one, an API
 * sign-up): made from the name, else the email's local part, else "user", with a number added when it is taken
 * or reserved. The database migration that gave existing accounts their usernames follows the same rule.
 */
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

/** The user with this username (any case); undefined when there is none */
export function findUserIdByUsername(db: Db, value: string): string | undefined {
  return db.select({ id: userTable.id }).from(userTable).where(eq(userTable.username, normalizeUsername(value))).get()?.id;
}
