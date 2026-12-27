import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { topicOfOwner } from "../households/activeOwner";
import { emitShoppingListChanged } from "../webhooks/events";

export function publishShoppingChanged(ctx: ServiceCtx, list: ActiveOwner & { id: string }, version: number): void {
  ctx.live.hub.publish(topicOfOwner(list), "changed", { resource: "shoppingList", version });
  emitShoppingListChanged(ctx, list, version);
}
