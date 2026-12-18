import type { AppContext } from "../../context";
import type { ShoppingListRow } from "../../db/schema";
import { householdTopic, userTopic } from "@risu/shared/live";
import { shoppingListResource } from "@risu/shared/shopping";
import { emitShoppingListChanged } from "../webhooks/events";

/** Tells the devices of everyone who uses the list (the household, or the one user) to reload it */
export function publishShoppingChanged(ctx: Pick<AppContext, "db" | "live" | "webhooks">, list: Pick<ShoppingListRow, "id" | "ownerType" | "ownerId">, version: number): void {
  const topic = list.ownerType === "household" ? householdTopic(list.ownerId) : userTopic(list.ownerId);
  ctx.live.hub.publish(topic, "changed", { resource: shoppingListResource, version });
  emitShoppingListChanged(ctx, list, version);
}
