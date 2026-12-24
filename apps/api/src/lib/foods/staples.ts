import type { Staples } from "@risu/shared/foods/pantry";
import type { DbCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { ActiveOwner } from "../households/activeOwner";
import { defaultStaples } from "@risu/shared/foods/pantry";
import { and, eq } from "drizzle-orm";
import { staples } from "../../db/schema";
import { activeOwnerOf } from "../households/activeOwner";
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
    .where(and(eq(staples.ownerType, owner.ownerType), eq(staples.ownerId, owner.ownerId)))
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
export function deleteStaplesOf(db: Pick<Db, "delete">, ownerType: "user" | "household", ownerId: string): void {
  db.delete(staples).where(and(eq(staples.ownerType, ownerType), eq(staples.ownerId, ownerId))).run();
}
