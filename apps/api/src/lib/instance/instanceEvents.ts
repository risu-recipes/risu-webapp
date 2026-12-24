import type { ServiceCtx } from "../../context";
import { instanceTopic } from "@risu/shared/live";

/** Tells every open app that instance-wide data changed, so it reloads it */
export function publishInstanceChanged(ctx: ServiceCtx, resource: "categories" | "labels"): void {
  ctx.live.hub.publish(instanceTopic, "changed", { resource });
}
