import type { RecipeOrigin } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "./permissions";
import { inArray } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { linkableUsername, ownerColumns } from "../users/owners";
import { readerFor } from "./permissions";

type Ctx = Pick<AppContext, "db" | "config">;

/**
 * The "based on" of copies, for all `rows` at once. While the original is readable for the viewer, title and
 * owner are its current ones; afterwards (deleted, private, or the viewer lost access) the saved snapshot.
 */
export function originsFor(ctx: Ctx, viewer: Viewer, rows: RecipeRow[]): Map<string, RecipeOrigin | null> {
  const result = new Map<string, RecipeOrigin | null>(rows.map((row) => [row.id, null]));
  const copies = rows.filter((row) => row.basedOnRecipeId);
  if (copies.length === 0) {
    return result;
  }
  const originals = new Map(ctx.db.select().from(recipes).where(inArray(recipes.id, copies.map((row) => row.basedOnRecipeId!))).all().map((row) => [row.id, row]));
  // The snapshot's owner too: their account may still exist after the original went away
  const ownerIds = [...new Set([...[...originals.values()].map((row) => row.ownerId), ...copies.flatMap((copy) => (copy.basedOnOwnerId ? [copy.basedOnOwnerId] : []))])];
  const owners = new Map((ownerIds.length === 0 ? [] : ctx.db.select(ownerColumns).from(userTable).where(inArray(userTable.id, ownerIds)).all()).map((owner) => [owner.id, owner]));
  const canRead = readerFor(ctx, viewer);
  for (const copy of copies) {
    const original = originals.get(copy.basedOnRecipeId!);
    const available = original !== undefined && canRead(original);
    const ownerId = available ? original.ownerId : copy.basedOnOwnerId ?? "";
    const owner = owners.get(ownerId);
    result.set(copy.id, {
      recipeId: copy.basedOnRecipeId!,
      ownerId,
      title: available ? original.title : copy.basedOnTitle ?? "",
      ownerName: (available && owner ? owner.displayName || owner.name : undefined) ?? copy.basedOnOwnerName ?? "",
      ownerUsername: linkableUsername(owner),
      available,
    });
  }
  return result;
}
