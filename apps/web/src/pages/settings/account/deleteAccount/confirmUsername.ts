import { normalizeUsername } from "@risu/shared/username";

/** Whether what was typed to confirm a step that cannot be undone is the username: any case, spaces around ignored */
export function matchesUsername(typed: string, username: string): boolean {
  return username !== "" && normalizeUsername(typed) === normalizeUsername(username);
}
