import type { liveResources } from "@risu/shared/live";
import type { ServiceCtx } from "../../context";
import { instanceTopic } from "@risu/shared/live";

/** Tells every open app that instance-wide data changed, so it reloads it */
export function publishInstanceChanged(ctx: ServiceCtx, resource: (typeof liveResources)[keyof typeof liveResources]): void {
  ctx.live.hub.publish(instanceTopic, "changed", { resource });
}
