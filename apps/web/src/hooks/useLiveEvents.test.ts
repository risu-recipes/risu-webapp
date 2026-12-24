import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLiveEvents } from "./useLiveEvents";

class FakeEventSource {
  static CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readyState = 1;
  closed = false;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  listeners = new Map<string, Array<(event: unknown) => void>>();

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close() {
    this.closed = true;
    this.readyState = FakeEventSource.CLOSED;
  }

  emit(type: string, data?: unknown) {
    if (type === "open") this.onopen?.();
    if (type === "error") this.onerror?.();
    for (const listener of this.listeners.get(type) ?? []) listener({ data: typeof data === "string" ? data : JSON.stringify(data) });
  }
}

const changed = (resource: string) => ({ id: "1", topic: "public", type: "changed", payload: { resource } });

const ping = { id: "0", topic: "public", type: "ping", payload: {} };

describe("useLiveEvents", () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    vi.useFakeTimers();
    vi.stubGlobal("EventSource", FakeEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens the live endpoint and calls the handler of the event type", () => {
    const onChanged = vi.fn();
    const onHello = vi.fn();
    renderHook(() => useLiveEvents({ changed: onChanged, hello: onHello }));
    const [source] = FakeEventSource.instances;
    expect(source.url).toBe("/api/v1/live");

    source.emit("changed", changed("shoppingList"));
    expect(onChanged).toHaveBeenCalledWith(changed("shoppingList"));
    expect(onHello).not.toHaveBeenCalled();
  });

  it("ignores events that are malformed or do not match their type", () => {
    const onChanged = vi.fn();
    renderHook(() => useLiveEvents({ changed: onChanged }));
    const [source] = FakeEventSource.instances;
    source.emit("changed", "{broken");
    source.emit("changed", { ...changed("x"), type: "hello" });
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("ignores event types without a handler", () => {
    renderHook(() => useLiveEvents({}));
    expect(() => FakeEventSource.instances[0].emit("changed", changed("x"))).not.toThrow();
  });

  it("calls the newest handlers without reconnecting", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ handler }) => useLiveEvents({ changed: handler }), { initialProps: { handler: first } });
    rerender({ handler: second });
    expect(FakeEventSource.instances).toHaveLength(1);
    FakeEventSource.instances[0].emit("changed", changed("x"));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("reconnects with a growing delay once the browser has given up", () => {
    renderHook(() => useLiveEvents({}));
    const [first] = FakeEventSource.instances;
    first.readyState = FakeEventSource.CLOSED;
    first.emit("error");
    expect(FakeEventSource.instances).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(FakeEventSource.instances).toHaveLength(2);

    const second = FakeEventSource.instances[1];
    second.readyState = FakeEventSource.CLOSED;
    second.emit("error");
    vi.advanceTimersByTime(1999);
    expect(FakeEventSource.instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeEventSource.instances).toHaveLength(3);
  });

  it("tells when the browser gave up, not when it retries by itself", () => {
    const onGiveUp = vi.fn();
    renderHook(() => useLiveEvents({}, { onGiveUp }));
    const [first] = FakeEventSource.instances;
    first.emit("error");
    expect(onGiveUp).not.toHaveBeenCalled();
    first.readyState = FakeEventSource.CLOSED;
    first.emit("error");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("starts over with the short delay after a successful connection", () => {
    renderHook(() => useLiveEvents({}));
    const first = FakeEventSource.instances[0];
    first.readyState = FakeEventSource.CLOSED;
    first.emit("error");
    vi.advanceTimersByTime(1000);
    const second = FakeEventSource.instances[1];
    second.emit("open");
    second.readyState = FakeEventSource.CLOSED;
    second.emit("error");
    vi.advanceTimersByTime(1000);
    expect(FakeEventSource.instances).toHaveLength(3);
  });

  it("leaves reconnecting to the browser while it is still trying", () => {
    renderHook(() => useLiveEvents({}));
    FakeEventSource.instances[0].readyState = 0;
    FakeEventSource.instances[0].emit("error");
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it("replaces a connection that went silent without an error", () => {
    renderHook(() => useLiveEvents({}));
    const [first] = FakeEventSource.instances;
    vi.advanceTimersByTime(50_000);
    first.emit("ping", ping);
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.instances).toHaveLength(1);
    vi.advanceTimersByTime(15_000);
    expect(first.closed).toBe(true);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(FakeEventSource.instances[1].closed).toBe(false);
  });

  it.each([
    ["the app is looked at again", () => document.dispatchEvent(new Event("visibilitychange"))],
    ["the network is back", () => window.dispatchEvent(new Event("online"))],
  ])("replaces a silent connection at once when %s", (_name, wake) => {
    renderHook(() => useLiveEvents({}));
    // Asleep: time goes by, but no timer runs
    vi.setSystemTime(Date.now() + 29_000);
    wake();
    expect(FakeEventSource.instances).toHaveLength(1);
    vi.setSystemTime(Date.now() + 2000);
    wake();
    expect(FakeEventSource.instances).toHaveLength(2);
    wake();
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("does not wait for its own retry when the app is looked at again", () => {
    renderHook(() => useLiveEvents({}));
    const [first] = FakeEventSource.instances;
    first.readyState = FakeEventSource.CLOSED;
    first.emit("error");
    vi.setSystemTime(Date.now() + 40_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(FakeEventSource.instances).toHaveLength(2);
    vi.advanceTimersByTime(10_000);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("closes the connection on unmount and does not reconnect", () => {
    const { unmount } = renderHook(() => useLiveEvents({}));
    const [source] = FakeEventSource.instances;
    unmount();
    expect(source.closed).toBe(true);
    source.emit("error");
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it("does not connect when disabled and uses a custom url", () => {
    const { rerender } = renderHook(({ enabled }) => useLiveEvents({}, { enabled, url: "/x" }), { initialProps: { enabled: false } });
    expect(FakeEventSource.instances).toHaveLength(0);
    rerender({ enabled: true });
    expect(FakeEventSource.instances[0].url).toBe("/x");
  });

  it("opens a new connection when the connection value changes", () => {
    const { rerender } = renderHook(({ connection }) => useLiveEvents({}, { connection }), { initialProps: { connection: 0 } });
    const [first] = FakeEventSource.instances;
    rerender({ connection: 1 });
    expect(first.closed).toBe(true);
    expect(FakeEventSource.instances).toHaveLength(2);
  });
});
