import type { RecipeOwner } from "@risu/shared/recipe";
import { deletedUserId } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";

/** The address of a user's public profile, or null for the placeholder of deleted accounts (and owners the page does not know), which have none */
export function profilePath(owner: Pick<RecipeOwner, "id" | "username">): string | null {
  return !owner.username || owner.id === deletedUserId || owner.username === deletedUsername ? null : `/u/${encodeURIComponent(owner.username)}`;
}
