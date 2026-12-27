import type { RecipeOwner } from "@risu/shared/recipe";
import { deletedUserId } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";

/** Null for the deleted-accounts placeholder and unknown owners */
export function profilePath(owner: Pick<RecipeOwner, "id" | "username">): string | null {
  return !owner.username || owner.id === deletedUserId || owner.username === deletedUsername ? null : `/u/${encodeURIComponent(owner.username)}`;
}
