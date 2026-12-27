import type { UsernameIssue } from "@risu/shared/username";
import { normalizeUsername, usernameIssue } from "@risu/shared/username";

/** A key of `common:username.errors`, or "" when fine */
export type UsernameError = "" | "required" | Exclude<UsernameIssue, ""> | "taken";

/** "" when it may be free */
export function usernameFormError(value: string): UsernameError {
  const username = normalizeUsername(value);
  return username ? usernameIssue(username) : "required";
}

/** Must look valid and differ from the own one */
export function isWorthChecking(username: string, own?: string): boolean {
  return username !== own && usernameIssue(username) === "";
}
