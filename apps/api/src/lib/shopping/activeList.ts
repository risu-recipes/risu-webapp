import type { AppContext } from "../../context";
import type { ShoppingListRow } from "../../db/schema";
import { and, eq } from "drizzle-orm";
import { shoppingLists } from "../../db/schema";
import { activeOwnerOf } from "../households/activeOwner";

type Ctx = Pick<AppContext, "db">;

/**
 * The list a user works on: their household's while they are in one, otherwise their own. The own list
 * is not touched meanwhile and comes back when they leave. Lists are created on first use.
 */
export function activeListFor(ctx: Ctx, userId: string): ShoppingListRow {
  const owner = activeOwnerOf(ctx.db, userId);
  const find = () =>
    ctx.db
      .select()
      .from(shoppingLists)
      .where(and(eq(shoppingLists.ownerType, owner.ownerType), eq(shoppingLists.ownerId, owner.ownerId)))
      .get();
  return find() ?? (ctx.db.insert(shoppingLists).values(owner).returning().get() as ShoppingListRow);
}
