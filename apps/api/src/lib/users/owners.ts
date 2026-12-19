import type { RecipeOwner } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import { deletedUserId } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";

/** The columns an owner object is made of, for selects and joins */
export const ownerColumns = { id: userTable.id, name: userTable.name, username: userTable.username, displayName: userTable.displayName };

export function toOwner(row: { id: string; name: string; username: string; displayName: string | null }): RecipeOwner {
  return { id: row.id, username: row.username, displayName: row.displayName || row.name };
}

/**
 * The owner as others see them. An account that no longer exists shows `fallbackName` (the name a saved entry
 * kept) under the placeholder's username, which has no profile.
 */
export function ownerOf(db: AppContext["db"], ownerId: string, fallbackName = ""): RecipeOwner {
  return ownerOrFallback(db.select(ownerColumns).from(userTable).where(eq(userTable.id, ownerId)).get(), ownerId, fallbackName);
}

/** `ownerOf` for a row the caller already looked up */
export function ownerOrFallback(row: Parameters<typeof toOwner>[0] | undefined, ownerId: string, fallbackName: string): RecipeOwner {
  return row ? toOwner(row) : { id: ownerId, username: deletedUsername, displayName: fallbackName };
}

/** The username to link a name to, for answers that name a person without a full owner object; null for the placeholder of deleted accounts, which has no profile */
export function linkableUsername(row: { id: string; username: string } | undefined): string | null {
  return !row || row.id === deletedUserId || row.username === deletedUsername ? null : row.username;
}
