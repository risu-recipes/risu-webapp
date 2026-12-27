import { normalizeUsername } from "@risu/shared/username";

/** Any case, surrounding spaces ignored */
export function matchesUsername(typed: string, username: string): boolean {
  return username !== "" && normalizeUsername(typed) === normalizeUsername(username);
}
