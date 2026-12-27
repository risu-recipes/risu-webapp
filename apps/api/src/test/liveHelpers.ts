import type { LiveEvent } from "@risu/shared/live";
import type { AppContext } from "../context";

export function listen(ctx: Pick<AppContext, "live">, topics: string[]): LiveEvent[] {
  const events: LiveEvent[] = [];
  ctx.live.hub.subscribe(topics, { onEvent: (event) => events.push(event), onClose: () => {} });
  return events;
}
