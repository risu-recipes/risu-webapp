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
/** The server sends a ping every 25 s, so a longer silence means that the connection is dead */
const maxSilenceMs = 60_000;
const silenceCheckMs = 15_000;
/** Someone who comes back to the app should not look at old data for another half minute */
const maxSilenceOnWakeMs = 30_000;

/**
 * Listens to the live channel and calls the handler for each event type.
 * EventSource retries by itself after a dropped connection; when the browser gives up
 * (for example the server answered with an error), this opens a new one with a growing delay.
 * A phone that slept or changed networks can hold a dead connection without any error, so a silent one is replaced too.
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
    let lastSignAt = 0;
    const noteSign = () => {
      lastSignAt = Date.now();
    };

    const connect = () => {
      noteSign();
      const current = new EventSource(url);
      source = current;
      current.onopen = () => {
        delay = firstRetryMs;
        noteSign();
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
          noteSign();
          const event = parseLiveEvent((message as MessageEvent<string>).data);
          if (event?.type !== type) return;
          const handler = handlersRef.current[type] as ((event: LiveEvent) => void) | undefined;
          handler?.(event);
        });
      }
    };

    const replaceWhenSilent = (limitMs: number) => {
      if (Date.now() - lastSignAt <= limitMs) return;
      clearTimeout(timer);
      source?.close();
      connect();
    };
    const onWake = () => {
      if (document.visibilityState === "visible") replaceWhenSilent(maxSilenceOnWakeMs);
    };

    connect();
    const silenceCheck = setInterval(replaceWhenSilent, silenceCheckMs, maxSilenceMs);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);
    return () => {
      stopped = true;
      clearInterval(silenceCheck);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onWake);
      clearTimeout(timer);
      source?.close();
    };
  }, [url, enabled, connection]);
}
