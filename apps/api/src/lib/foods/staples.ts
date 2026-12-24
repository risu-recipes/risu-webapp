import type { Staples } from "@risu/shared/foods/pantry";
import type { DbCtx } from "../../context";
import type { Writer } from "../../db/connection";
import type { ActiveOwner } from "../households/activeOwner";
import { defaultStaples } from "@risu/shared/foods/pantry";
import { staples } from "../../db/schema";
import { activeOwnerOf, ownedBy } from "../households/activeOwner";
import { getCatalog } from "./catalog";

/** The staples a user works with: their household's while they are in one, else their own; the defaults until changed */
export function staplesOf(ctx: DbCtx, userId: string): Staples {
  const owner = activeOwnerOf(ctx.db, userId);
  return { foodIds: staplesOfOwner(ctx, owner), household: owner.ownerType === "household" };
}

/** The staples of a household or a user (the defaults until changed) */
export function staplesOfOwner(ctx: DbCtx, owner: ActiveOwner): string[] {
  const row = ctx.db
    .select({ foodIds: staples.foodIds })
    .from(staples)
    .where(ownedBy(staples, owner))
    .get();
  const catalog = getCatalog(ctx);
  // A food deleted since (or merged into another) drops out, or answers with its new id
  return [...new Set((row?.foodIds ?? [...defaultStaples]).map(catalog.resolveId).filter((id) => catalog.byId.has(id)))];
}

/** Replaces the staples; foods the list does not have are dropped */
export function setStaples(ctx: DbCtx, userId: string, foodIds: readonly string[]): Staples {
  const owner = activeOwnerOf(ctx.db, userId);
  const catalog = getCatalog(ctx);
  const known = [...new Set(foodIds.map(catalog.resolveId).filter((id) => catalog.byId.has(id)))];
  ctx.db
    .insert(staples)
    .values({ ...owner, foodIds: known })
    .onConflictDoUpdate({ target: [staples.ownerType, staples.ownerId], set: { foodIds: known, updatedAt: new Date() } })
    .run();
  return staplesOf(ctx, userId);
}

/** Staples go with their owner; no foreign key points at the owner */
export function deleteStaplesOf(db: Writer, owner: ActiveOwner): void {
  db.delete(staples).where(ownedBy(staples, owner)).run();
}
