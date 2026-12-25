import type { LiveEvent } from "@risu/shared/live";
import type { Context } from "hono";
import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { streamSSE } from "hono/streaming";
import { CodedHttpException } from "../lib/http/errors";
import { readStored } from "../lib/instance/storedValue";
import { maxTopicsPerConnection } from "../lib/live/hub";
import { reconnectHintMs } from "../lib/live/live";
import { buildVersion } from "../lib/web/buildVersion";

export function streamLive(ctx: AppContext) {
  const { hub, resolveTopics, heartbeatMs } = ctx.live;
  const version = buildVersion(ctx.config.server.web_dir);
  // A restore starts the server again, so it stays the same while this one runs
  const restoredAt = (readStored(ctx, "restoredAt") as string | undefined) ?? null;

  return async (c: Context<AppEnv>) => {
    // loadSession already authenticated the request; asking Better Auth again would cost a second session lookup
    const { topics, accepts, owner, endsAt } = resolveTopics({ user: c.get("user"), session: c.get("session"), apiKey: c.get("apiKey") });
    if (topics.length === 0) {
      throw new CodedHttpException(403, "forbidden", "No topics to listen to");
    }
    if (new Set(topics).size > maxTopicsPerConnection) {
      throw new CodedHttpException(400, "validation_failed", "Too many topics");
    }

    if (hub.isFullFor(owner)) {
      throw new CodedHttpException(503, "server_busy", "Too many live connections right now, try again later");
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
      // Looked at with every event and heartbeat: a timer cannot wait longer than 24 days, and sessions last 30
      const hasExpired = () => {
        const isOver = endsAt instanceof Date && endsAt.getTime() <= Date.now();
        if (isOver) end();
        return isOver;
      };

      // Ids count this connection's events only; the hub's instance-wide counter would show how busy other users are
      let sent = 0;
      const unsubscribe = hub.subscribe(topics, {
        onEvent: (event) => {
          if (hasExpired() || (accepts && !accepts(event))) {
            return;
          }
          const id = String(++sent);
          enqueue(() => stream.writeSSE({ id, event: event.type, data: JSON.stringify({ ...event, id }) }));
        },
        onClose: end,
        owner,
      });
      const ping = JSON.stringify({ id: "0", topic: topics[0], type: "ping", payload: {} } satisfies LiveEvent);
      const heartbeat = setInterval(() => {
        if (!hasExpired()) enqueue(() => stream.writeSSE({ event: "ping", data: ping }));
      }, heartbeatMs);
      stream.onAbort(end);

      const hello = { id: "0", topic: topics[0], type: "hello", payload: { topics, version, restoredAt } } satisfies LiveEvent;
      enqueue(() => stream.writeSSE({ event: "hello", data: JSON.stringify(hello), retry: reconnectHintMs }));

      await ended;
      clearInterval(heartbeat);
      unsubscribe();
      await chain;
    });
  };
}
