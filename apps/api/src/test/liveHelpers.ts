import type { LiveEvent } from "@risu/shared/live";
import type { AppContext } from "../context";

/** Listens on the topics as a connected device would; the events are added to the returned list as they are sent */
export function listen(ctx: Pick<AppContext, "live">, topics: string[]): LiveEvent[] {
  const events: LiveEvent[] = [];
  ctx.live.hub.subscribe(topics, { onEvent: (event) => events.push(event), onClose: () => {} });
  return events;
}
