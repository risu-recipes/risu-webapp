import type { Context } from "hono";
import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { maxTopicsPerConnection } from "../lib/live/hub";
import { reconnectHintMs } from "../lib/live/live";

export function streamLive(ctx: AppContext) {
  const { hub, resolveTopics, heartbeatMs } = ctx.live;

  return async (c: Context<AppEnv>) => {
    // loadSession already authenticated the request; asking Better Auth again would cost a second session lookup
    const resolved = await resolveTopics({ user: c.get("user"), session: c.get("session"), apiKey: c.get("apiKey") });
    const { topics, accepts, owner } = Array.isArray(resolved) ? { topics: resolved, accepts: undefined, owner: undefined } : resolved;
    if (topics.length === 0) {
      throw new HTTPException(403, { message: "No topics to listen to" });
    }
    if (new Set(topics).size > maxTopicsPerConnection) {
      throw new HTTPException(400, { message: "Too many topics" });
    }

    if (hub.isFullFor(owner)) {
      throw new HTTPException(503, { message: "Too many live connections right now, try again later" });
    }

    // Tell reverse proxies not to buffer the stream
    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream) => {
      // Writes go through one chain so events keep their order
      let chain: Promise<unknown> = Promise.resolve();
      const enqueue = (write: () => Promise<unknown>) => {
        chain = chain.then(write).catch(() => {});
      };

      let end = () => {};
      const ended = new Promise<void>((resolve) => {
        end = resolve;
      });

      // Ids count this connection's events only; the hub's instance-wide counter would show how busy other users are
      let sent = 0;
      const unsubscribe = hub.subscribe(topics, {
        onEvent: (event) => {
          if (accepts && !accepts(event)) {
            return;
          }
          const id = String(++sent);
          enqueue(() => stream.writeSSE({ id, event: event.type, data: JSON.stringify({ ...event, id }) }));
        },
        onClose: end,
        owner,
      });
      const heartbeat = setInterval(() => enqueue(() => stream.write(": heartbeat\n\n")), heartbeatMs);
      stream.onAbort(end);

      const hello = { id: "0", topic: topics[0], type: "hello", payload: { topics } };
      enqueue(() => stream.writeSSE({ event: "hello", data: JSON.stringify(hello), retry: reconnectHintMs }));

      await ended;
      clearInterval(heartbeat);
      unsubscribe();
      await chain;
    });
  };
}
