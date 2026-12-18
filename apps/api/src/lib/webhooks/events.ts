import type { AppContext } from "../../context";
import type { ShoppingListRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";

type Ctx = Pick<AppContext, "db" | "webhooks">;

/** Recipe events go to the owner's webhooks only, with no content beyond the title and visibility */
export function emitRecipeEvent(ctx: Pick<AppContext, "webhooks">, event: "recipe.created" | "recipe.updated" | "recipe.deleted", recipe: { id: string; ownerId: string; title: string; visibility: string }): void {
  ctx.webhooks.emit({ event, userIds: [recipe.ownerId], data: { id: recipe.id, title: recipe.title, visibility: recipe.visibility } });
}

export function emitCooked(ctx: Pick<AppContext, "webhooks">, userId: string, recipe: { id: string; title: string }, cookedAt: Date): void {
  ctx.webhooks.emit({ event: "recipe.cooked", userIds: [userId], data: { id: recipe.id, title: recipe.title, cookedAt: cookedAt.toISOString() } });
}

/** The list's users: every household member for a household list; the payload says which kind and nothing about its content */
export function emitShoppingListChanged(ctx: Ctx, list: Pick<ShoppingListRow, "id" | "ownerType" | "ownerId">, version: number): void {
  const userIds =
    list.ownerType === "household"
      ? ctx.db.select({ userId: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, list.ownerId)).all().map((row) => row.userId)
      : [list.ownerId];
  ctx.webhooks.emit({ event: "shopping_list.changed", userIds, data: { id: list.id, version, scope: list.ownerType } });
}

/** For the meal plan API: call it when a plan changes; `ownerType` follows the shopping list (a household plan reaches all members) */
export function emitMealPlanChanged(ctx: Ctx, plan: { id: string; ownerType: "user" | "household"; ownerId: string }): void {
  const userIds =
    plan.ownerType === "household"
      ? ctx.db.select({ userId: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, plan.ownerId)).all().map((row) => row.userId)
      : [plan.ownerId];
  ctx.webhooks.emit({ event: "meal_plan.changed", userIds, data: { id: plan.id, scope: plan.ownerType } });
}
