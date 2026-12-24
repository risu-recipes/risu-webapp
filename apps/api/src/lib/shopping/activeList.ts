import type { DbCtx } from "../../context";
import type { Writer } from "../../db/connection";
import type { ShoppingListRow } from "../../db/schema";
import type { ActiveOwner } from "../households/activeOwner";
import { shoppingLists } from "../../db/schema";
import { activeOwnerOf, ownedBy } from "../households/activeOwner";

/**
 * The list a user works on: their household's while they are in one, otherwise their own. The own list
 * is not touched meanwhile and comes back when they leave.
 */
export function activeListFor(ctx: DbCtx, userId: string): ShoppingListRow {
  return listOfOwner(ctx.db, activeOwnerOf(ctx.db, userId));
}

/** The one list of a user or a household, created on first use */
export function listOfOwner(db: Writer, owner: ActiveOwner): ShoppingListRow {
  return db.select().from(shoppingLists).where(ownedBy(shoppingLists, owner)).get() ?? db.insert(shoppingLists).values(owner).returning().get();
}

/** Lists go with their owner (groups and items cascade); no foreign key points at the owner */
export function deleteShoppingListsOf(db: Writer, owner: ActiveOwner): void {
  db.delete(shoppingLists).where(ownedBy(shoppingLists, owner)).run();
}
