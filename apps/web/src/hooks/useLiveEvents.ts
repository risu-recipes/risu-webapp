import type { LiveEvent, LiveEventOf, LiveEventType } from "@risu/shared/live";
import { liveEventTypes, parseLiveEvent } from "@risu/shared/live";
import { useEffect, useRef } from "react";

export type LiveHandlers = { [T in LiveEventType]?: (event: LiveEventOf<T>) => void };

interface Options {
  url?: string;
  enabled?: boolean;
  /** A new value closes the connection and opens another one */
  connection?: number;
  /** Called each time the browser gives up on the connection (the server refused it or is down) */
  onGiveUp?: () => void;
}

const firstRetryMs = 1000;
const maxRetryMs = 30_000;

/**
 * Listens to the live channel and calls the handler for each event type.
 * EventSource retries by itself after a dropped connection; when the browser gives up
 * (for example the server answered with an error), this opens a new one with a growing delay.
 */
export function useLiveEvents(handlers: LiveHandlers, { url = "/api/v1/live", enabled = true, connection = 0, onGiveUp }: Options = {}) {
  // Always call the latest handlers without reconnecting when their identity changes
  const handlersRef = useRef(handlers);
  const onGiveUpRef = useRef(onGiveUp);
  useEffect(() => {
    handlersRef.current = handlers;
    onGiveUpRef.current = onGiveUp;
  });

  useEffect(() => {
    if (!enabled) return;

    let source: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = firstRetryMs;
    let stopped = false;

    const connect = () => {
      const current = new EventSource(url);
      source = current;
      current.onopen = () => {
        delay = firstRetryMs;
      };
      current.onerror = () => {
        if (stopped || current.readyState !== EventSource.CLOSED) return;
        onGiveUpRef.current?.();
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, maxRetryMs);
      };
      for (const type of liveEventTypes) {
        // Closing the EventSource in the cleanup drops its listeners
        // eslint-disable-next-line react/web-api-no-leaked-event-listener
        current.addEventListener(type, (message) => {
          const event = parseLiveEvent((message as MessageEvent<string>).data);
          if (event?.type !== type) return;
          const handler = handlersRef.current[type] as ((event: LiveEvent) => void) | undefined;
          handler?.(event);
        });
      }
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      source?.close();
    };
  }, [url, enabled, connection]);
}
