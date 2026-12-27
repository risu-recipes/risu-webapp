import type { RecipeOwner } from "@risu/shared/recipe";
import type { Db, Reader } from "../../db/connection";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { deletedUserId, shownName } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { eq, inArray } from "drizzle-orm";
import { distinct } from "../../db/distinct";
import { user as userTable } from "../../db/schema";

export const ownerColumns = { id: userTable.id, name: userTable.name, username: userTable.username, displayName: userTable.displayName };

export type OwnerRow = Pick<typeof userTable.$inferSelect, "id" | "name" | "username" | "displayName">;

/** Gone accounts are missing */
export function ownersById(db: Reader, ids: (string | null)[]): Map<string, OwnerRow> {
  const rows = db.select(ownerColumns).from(userTable).where(inArray(userTable.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Empty when the account is gone */
export function shownNameOf(db: Reader, userId: string): string {
  const row = db.select(ownerColumns).from(userTable).where(eq(userTable.id, userId)).get();
  return row ? shownName(row) : "";
}

/** Only one this server serves, never a login provider's picture */
export function publicAvatarOf(image: string | null | undefined): string | null {
  return image && isOwnAvatarUrl(image) ? image : null;
}

export function toOwner(row: OwnerRow): RecipeOwner {
  return { id: row.id, username: row.username, displayName: shownName(row) };
}

/** A gone account shows `fallbackName` under the placeholder's username */
export function ownerOf(db: Db, ownerId: string, fallbackName = ""): RecipeOwner {
  return ownerOrFallback(db.select(ownerColumns).from(userTable).where(eq(userTable.id, ownerId)).get(), ownerId, fallbackName);
}

export function ownerOrFallback(row: OwnerRow | undefined, ownerId: string, fallbackName: string): RecipeOwner {
  return row ? toOwner(row) : { id: ownerId, username: deletedUsername, displayName: fallbackName };
}

/** Null for the deleted-account placeholder, which has no profile */
export function linkableUsername(row: { id: string; username: string } | undefined): string | null {
  return !row || row.id === deletedUserId || row.username === deletedUsername ? null : row.username;
}
