import type { RecipeOrigin } from "@risu/shared/recipe";
import type { DbConfigCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { shownName } from "@risu/shared/user";
import { and, eq, inArray } from "drizzle-orm";
import { distinct } from "../../db/distinct";
import { peerRecipes, peers } from "../../db/schema";
import { isAnswering } from "../communities/answering";
import { readerFor } from "../permissions/reader";
import { linkableUsername, ownersById } from "../users/owners";
import { recipeHeadsById } from "./recipeRows";

const peerRecipeKey = (peerKey: string, recipeId: string) => `${peerKey}/${recipeId}`;

/** Which originals on other servers the viewer can open: those Discover can show, for signed-in people */
function listedOnPeers({ db, config }: DbConfigCtx, viewer: Viewer, copies: Pick<RecipeRow, "basedOnRecipeId" | "basedOnPeerKey">[]): Set<string> {
  const fromPeers = copies.filter((copy) => copy.basedOnPeerKey);
  if (!viewer || !config.communities.enabled || fromPeers.length === 0) {
    return new Set();
  }
  const keys = distinct(fromPeers.map((copy) => copy.basedOnPeerKey));
  const ids = distinct(fromPeers.map((copy) => copy.basedOnRecipeId));
  const rows = db
    .select({ peerKey: peerRecipes.peerKey, recipeId: peerRecipes.recipeId })
    .from(peerRecipes)
    .innerJoin(peers, eq(peers.key, peerRecipes.peerKey))
    .where(and(inArray(peerRecipes.peerKey, keys), inArray(peerRecipes.recipeId, ids), isAnswering()))
    .all();
  return new Set(rows.map((row) => peerRecipeKey(row.peerKey, row.recipeId)));
}

/**
 * The "based on" of copies, for all `rows` at once. While the original is readable for the viewer, title and
 * owner are its current ones; afterwards (deleted, private, or the viewer lost access) the saved snapshot.
 */
export function originsFor(ctx: DbConfigCtx, viewer: Viewer, rows: Pick<RecipeRow, "id" | "basedOnRecipeId" | "basedOnOwnerId" | "basedOnOwnerName" | "basedOnTitle" | "basedOnPeerKey">[]): Map<string, RecipeOrigin | null> {
  const result = new Map<string, RecipeOrigin | null>(rows.map((row) => [row.id, null]));
  const copies = rows.filter((row) => row.basedOnRecipeId);
  if (copies.length === 0) {
    return result;
  }
  // The id of a recipe on another server says nothing here, even when a recipe of ours has the same
  const originals = recipeHeadsById(ctx.db, copies.filter((row) => !row.basedOnPeerKey).map((row) => row.basedOnRecipeId));
  const listed = listedOnPeers(ctx, viewer, copies);
  // The snapshot's owner too: their account may still exist after the original went away
  const owners = ownersById(ctx.db, [...[...originals.values()].map((row) => row.ownerId), ...copies.map((copy) => copy.basedOnOwnerId)]);
  const canRead = readerFor(ctx, viewer);
  for (const copy of copies) {
    if (copy.basedOnPeerKey) {
      const available = listed.has(peerRecipeKey(copy.basedOnPeerKey, copy.basedOnRecipeId!));
      result.set(copy.id, { recipeId: copy.basedOnRecipeId!, ownerId: "", title: copy.basedOnTitle ?? "", ownerName: copy.basedOnOwnerName ?? "", ownerUsername: null, available, serverKey: copy.basedOnPeerKey });
      continue;
    }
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
      serverKey: null,
    });
  }
  return result;
}
