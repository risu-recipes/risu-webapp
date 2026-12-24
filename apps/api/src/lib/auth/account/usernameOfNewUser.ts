import type { Db } from "../../../db/connection";
import { normalizeUsername, usernameIssue } from "@risu/shared/username";
import { APIError } from "better-auth/api";
import { generateUsername, isUsernameTaken } from "../../users/usernames";

/**
 * The username a new account gets: the one chosen at sign-up after checking it, or one made from the name
 * (provider logins, API sign-ups without one). The unique index stays the last word when two sign-ups race.
 */
export function newUsername(db: Db, user: { name: string; email: string; username?: unknown }): string {
  if (typeof user.username !== "string" || user.username.trim() === "") {
    return generateUsername(db, user.name, user.email);
  }
  const username = normalizeUsername(user.username);
  const issue = usernameIssue(username);
  if (issue === "reserved") {
    throw new APIError("BAD_REQUEST", { message: "This username is reserved", code: "USERNAME_RESERVED" });
  }
  if (issue) {
    throw new APIError("BAD_REQUEST", { message: "Use 3 to 30 lowercase letters, digits, _ or -, starting with a letter or digit", code: "USERNAME_INVALID" });
  }
  if (isUsernameTaken(db, username)) {
    throw new APIError("CONFLICT", { message: "This username is taken", code: "USERNAME_TAKEN" });
  }
  return username;
}
