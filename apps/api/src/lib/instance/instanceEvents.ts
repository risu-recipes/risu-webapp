import type { ServiceCtx } from "../../context";
import { instanceTopic } from "@risu/shared/live";

export function publishInstanceChanged(ctx: ServiceCtx, resource: "categories" | "labels"): void {
  ctx.live.hub.publish(instanceTopic, "changed", { resource });
}
