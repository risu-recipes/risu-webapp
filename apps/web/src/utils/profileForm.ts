import { maxBioLength, maxDisplayNameLength } from "@risu/shared/user";
import { normalizeUsername } from "@risu/shared/username";

export interface ProfileErrors {
  displayName: "" | "tooLong";
  bio: "" | "tooLong";
}

/** Each value is a key of `settings:profile.errors`, or "" when fine */
export function validateProfile(displayName: string, bio: string): ProfileErrors {
  return {
    displayName: displayName.trim().length > maxDisplayNameLength ? "tooLong" : "",
    bio: bio.trim().length > maxBioLength ? "tooLong" : "",
  };
}

export interface ProfilePatch {
  displayName?: string;
  bio?: string;
  username?: string;
}

/** The fields that differ from the saved profile; null when nothing changed. `username` is left out when not given */
export function profilePatch(
  saved: { displayName: string | null; bio: string | null; username?: string },
  displayName: string,
  bio: string,
  username?: string
): ProfilePatch | null {
  const patch: ProfilePatch = {};
  if (displayName.trim() !== (saved.displayName ?? "")) patch.displayName = displayName.trim();
  if (bio.trim() !== (saved.bio ?? "")) patch.bio = bio.trim();
  if (username !== undefined && normalizeUsername(username) !== saved.username) patch.username = normalizeUsername(username);
  return Object.keys(patch).length > 0 ? patch : null;
}
