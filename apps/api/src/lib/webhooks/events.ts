import type { WebhookRecipe } from "@risu/shared/webhook";
import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { maxWebhookRecipes } from "@risu/shared/webhook";
import { memberIdsOfOwner } from "../households/activeOwner";

type RecipeEvent = "recipe.created" | "recipe.updated" | "recipe.deleted";

/** Owner's webhooks only; no content beyond title and visibility */
export function emitRecipeEvent(ctx: ServiceCtx, event: RecipeEvent, recipe: WebhookRecipe & { ownerId: string }): void {
  emitRecipeEvents(ctx, event, recipe.ownerId, [recipe]);
}

/** One event for many recipes (a few when very many) */
export function emitRecipeEvents(ctx: ServiceCtx, event: RecipeEvent, ownerId: string, recipes: WebhookRecipe[]): void {
  for (let start = 0; start < recipes.length; start += maxWebhookRecipes) {
    const part = recipes.slice(start, start + maxWebhookRecipes).map(({ id, title, visibility }) => ({ id, title, visibility }));
    ctx.webhooks.emit({ event, userIds: [ownerId], data: { recipes: part } });
  }
}

/** `serverKey` when the recipe is from another server or a source */
export function emitCooked(ctx: ServiceCtx, userId: string, { id, title, serverKey }: { id: string; title: string; serverKey?: string }, cookedAt: Date): void {
  ctx.webhooks.emit({ event: "recipe.cooked", userIds: [userId], data: { id, title, ...(serverKey ? { serverKey } : {}), cookedAt: cookedAt.toISOString() } });
}

/** All users of the list; no content in the payload */
export function emitShoppingListChanged(ctx: ServiceCtx, list: ActiveOwner & { id: string }, version: number): void {
  ctx.webhooks.emit({ event: "shopping_list.changed", userIds: memberIdsOfOwner(ctx.db, list), data: { id: list.id, version, scope: list.ownerType } });
}

/** Everyone who uses the plan */
export function emitMealPlanChanged(ctx: ServiceCtx, plan: ActiveOwner & { id: string }): void {
  ctx.webhooks.emit({ event: "meal_plan.changed", userIds: memberIdsOfOwner(ctx.db, plan), data: { id: plan.id, scope: plan.ownerType } });
}
