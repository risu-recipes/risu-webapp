import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { topicOfOwner } from "../households/activeOwner";
import { emitShoppingListChanged } from "../webhooks/events";

/** Tells the devices of everyone who uses the list (the household, or the one user) to reload it */
export function publishShoppingChanged(ctx: ServiceCtx, list: ActiveOwner & { id: string }, version: number): void {
  ctx.live.hub.publish(topicOfOwner(list), "changed", { resource: "shoppingList", version });
  emitShoppingListChanged(ctx, list, version);
}
