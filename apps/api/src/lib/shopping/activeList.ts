import type { DbCtx } from "../../context";
import type { Writer } from "../../db/connection";
import type { ShoppingListRow } from "../../db/schema";
import type { ActiveOwner } from "../households/activeOwner";
import { shoppingLists } from "../../db/schema";
import { activeOwnerOf, ownedBy } from "../households/activeOwner";

/** The household's list while in one; the own list comes back on leaving */
export function activeListFor(ctx: DbCtx, userId: string): ShoppingListRow {
  return listOfOwner(ctx.db, activeOwnerOf(ctx.db, userId));
}

/** Created on first use */
export function listOfOwner(db: Writer, owner: ActiveOwner): ShoppingListRow {
  return db.select().from(shoppingLists).where(ownedBy(shoppingLists, owner)).get() ?? db.insert(shoppingLists).values(owner).returning().get();
}

/** No foreign key points at the owner (groups and items cascade) */
export function deleteShoppingListsOf(db: Writer, owner: ActiveOwner): void {
  db.delete(shoppingLists).where(ownedBy(shoppingLists, owner)).run();
}
