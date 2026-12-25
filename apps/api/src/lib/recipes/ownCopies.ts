import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import { and, desc, eq, inArray } from "drizzle-orm";
import { recipes } from "../../db/schema";

/** A recipe of this server (`peerKey` null), or of another one in a community */
interface Original {
  peerKey: string | null;
  recipeId: string;
}

const keyOf = ({ peerKey, recipeId }: Original) => `${peerKey ?? ""}/${recipeId}`;

/** Finds the id of the copy the viewer made of each of these recipes, the newest one when there are several; null without one */
export function ownCopiesOf(db: Db, viewer: Viewer, originals: Original[]): (original: Original) => string | null {
  const copies = new Map<string, string>();
  if (viewer && originals.length > 0) {
    const rows = db
      .select({ id: recipes.id, peerKey: recipes.basedOnPeerKey, recipeId: recipes.basedOnRecipeId })
      .from(recipes)
      .where(and(eq(recipes.ownerId, viewer.id), inArray(recipes.basedOnRecipeId, originals.map(({ recipeId }) => recipeId))))
      .orderBy(desc(recipes.createdAt), desc(recipes.id))
      .all();
    for (const { id, peerKey, recipeId } of rows) {
      const key = keyOf({ peerKey, recipeId: recipeId! });
      if (!copies.has(key)) {
        copies.set(key, id);
      }
    }
  }
  return (original) => copies.get(keyOf(original)) ?? null;
}
