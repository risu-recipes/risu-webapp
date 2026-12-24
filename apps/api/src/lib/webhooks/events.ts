import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { memberIdsOfOwner } from "../households/activeOwner";

/** Recipe events go to the owner's webhooks only, with no content beyond the title and visibility */
export function emitRecipeEvent(ctx: ServiceCtx, event: "recipe.created" | "recipe.updated" | "recipe.deleted", recipe: { id: string; ownerId: string; title: string; visibility: string }): void {
  ctx.webhooks.emit({ event, userIds: [recipe.ownerId], data: { id: recipe.id, title: recipe.title, visibility: recipe.visibility } });
}

export function emitCooked(ctx: ServiceCtx, userId: string, recipe: { id: string; title: string }, cookedAt: Date): void {
  ctx.webhooks.emit({ event: "recipe.cooked", userIds: [userId], data: { id: recipe.id, title: recipe.title, cookedAt: cookedAt.toISOString() } });
}

/** The list's users: every household member for a household list; the payload says which kind and nothing about its content */
export function emitShoppingListChanged(ctx: ServiceCtx, list: ActiveOwner & { id: string }, version: number): void {
  ctx.webhooks.emit({ event: "shopping_list.changed", userIds: memberIdsOfOwner(ctx.db, list), data: { id: list.id, version, scope: list.ownerType } });
}

/** Like the shopping list: everyone who uses the plan */
export function emitMealPlanChanged(ctx: ServiceCtx, plan: ActiveOwner & { id: string }): void {
  ctx.webhooks.emit({ event: "meal_plan.changed", userIds: memberIdsOfOwner(ctx.db, plan), data: { id: plan.id, scope: plan.ownerType } });
}
