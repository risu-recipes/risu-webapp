import type { WebhookRecipe } from "@risu/shared/webhook";
import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { maxWebhookRecipes } from "@risu/shared/webhook";
import { memberIdsOfOwner } from "../households/activeOwner";

type RecipeEvent = "recipe.created" | "recipe.updated" | "recipe.deleted";

/** Recipe events go to the owner's webhooks only, with no content beyond the title and visibility */
export function emitRecipeEvent(ctx: ServiceCtx, event: RecipeEvent, recipe: WebhookRecipe & { ownerId: string }): void {
  emitRecipeEvents(ctx, event, recipe.ownerId, [recipe]);
}

/** What one change did to many recipes of the same owner, in one event (a few when there are very many) */
export function emitRecipeEvents(ctx: ServiceCtx, event: RecipeEvent, ownerId: string, recipes: WebhookRecipe[]): void {
  for (let start = 0; start < recipes.length; start += maxWebhookRecipes) {
    const part = recipes.slice(start, start + maxWebhookRecipes).map(({ id, title, visibility }) => ({ id, title, visibility }));
    ctx.webhooks.emit({ event, userIds: [ownerId], data: { recipes: part } });
  }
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
