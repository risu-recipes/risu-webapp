import type { RecipeOwner } from "@risu/shared/recipe";
import type { Db, Reader } from "../../db/connection";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { deletedUserId, shownName } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { eq, inArray } from "drizzle-orm";
import { distinct } from "../../db/distinct";
import { user as userTable } from "../../db/schema";

/** The columns an owner object is made of, for selects and joins */
export const ownerColumns = { id: userTable.id, name: userTable.name, username: userTable.username, displayName: userTable.displayName };

/** A user as `ownerColumns` selects them */
export type OwnerRow = Pick<typeof userTable.$inferSelect, "id" | "name" | "username" | "displayName">;

/** The people behind the ids, by id; accounts that are gone are missing */
export function ownersById(db: Reader, ids: (string | null)[]): Map<string, OwnerRow> {
  const rows = db.select(ownerColumns).from(userTable).where(inArray(userTable.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** What a user is called; empty when the account is gone */
export function shownNameOf(db: Reader, userId: string): string {
  const row = db.select(ownerColumns).from(userTable).where(eq(userTable.id, userId)).get();
  return row ? shownName(row) : "";
}

/** The avatar others may see: only one this server serves, never the picture of a login provider */
export function publicAvatarOf(image: string | null | undefined): string | null {
  return image && isOwnAvatarUrl(image) ? image : null;
}

export function toOwner(row: OwnerRow): RecipeOwner {
  return { id: row.id, username: row.username, displayName: shownName(row) };
}

/**
 * The owner as others see them. An account that no longer exists shows `fallbackName` (the name a saved entry
 * kept) under the placeholder's username, which has no profile.
 */
export function ownerOf(db: Db, ownerId: string, fallbackName = ""): RecipeOwner {
  return ownerOrFallback(db.select(ownerColumns).from(userTable).where(eq(userTable.id, ownerId)).get(), ownerId, fallbackName);
}

/** `ownerOf` for a row the caller already looked up */
export function ownerOrFallback(row: OwnerRow | undefined, ownerId: string, fallbackName: string): RecipeOwner {
  return row ? toOwner(row) : { id: ownerId, username: deletedUsername, displayName: fallbackName };
}

/** The username to link a name to, for answers that name a person without a full owner object; null for the placeholder of deleted accounts, which has no profile */
export function linkableUsername(row: { id: string; username: string } | undefined): string | null {
  return !row || row.id === deletedUserId || row.username === deletedUsername ? null : row.username;
}
