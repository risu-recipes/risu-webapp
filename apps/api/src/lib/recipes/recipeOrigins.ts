import type { RecipeOrigin } from "@risu/shared/recipe";
import type { DbConfigCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { shownName } from "@risu/shared/user";
import { readerFor } from "../permissions/reader";
import { linkableUsername, ownersById } from "../users/owners";
import { recipeHeadsById } from "./recipeRows";

/**
 * The "based on" of copies, for all `rows` at once. While the original is readable for the viewer, title and
 * owner are its current ones; afterwards (deleted, private, or the viewer lost access) the saved snapshot.
 */
export function originsFor(ctx: DbConfigCtx, viewer: Viewer, rows: Pick<RecipeRow, "id" | "basedOnRecipeId" | "basedOnOwnerId" | "basedOnOwnerName" | "basedOnTitle">[]): Map<string, RecipeOrigin | null> {
  const result = new Map<string, RecipeOrigin | null>(rows.map((row) => [row.id, null]));
  const copies = rows.filter((row) => row.basedOnRecipeId);
  if (copies.length === 0) {
    return result;
  }
  const originals = recipeHeadsById(ctx.db, copies.map((row) => row.basedOnRecipeId));
  // The snapshot's owner too: their account may still exist after the original went away
  const owners = ownersById(ctx.db, [...[...originals.values()].map((row) => row.ownerId), ...copies.map((copy) => copy.basedOnOwnerId)]);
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
      ownerName: (available && owner ? shownName(owner) : undefined) ?? copy.basedOnOwnerName ?? "",
      ownerUsername: linkableUsername(owner),
      available,
    });
  }
  return result;
}
