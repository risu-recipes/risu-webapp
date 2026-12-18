import type { UsernameIssue } from "@risu/shared/username";
import { normalizeUsername, usernameIssue } from "@risu/shared/username";

/** A key of `common:username.errors`, or "" when fine */
export type UsernameError = "" | "required" | Exclude<UsernameIssue, ""> | "taken";

/** What is wrong with a typed username before the server is asked; "" when it may be free */
export function usernameFormError(value: string): UsernameError {
  const username = normalizeUsername(value);
  return username ? usernameIssue(username) : "required";
}

/** Whether the server should be asked about `username` (normalized): it must look valid and differ from the own one */
export function isWorthChecking(username: string, own?: string): boolean {
  return username !== own && usernameIssue(username) === "";
}
