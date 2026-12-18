import { afterEach, describe, expect, it, vi } from "vitest";
import { lazyPage, preloadPages, preloadPagesWhenIdle } from "./lazyPage";

const Page = () => null;

describe("preloadPages", () => {
  it("loads every page made with lazyPage", async () => {
    const load = vi.fn(async () => ({ Page }));
    lazyPage(load, "Page");
    await preloadPages();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("loads one page after the other", async () => {
    const order: string[] = [];
    let finishFirst!: () => void;
    const first = vi.fn(() => new Promise<void>((resolve) => {
      order.push("first started");
      finishFirst = () => {
        order.push("first done");
        resolve();
      };
    }));
    const second = vi.fn(async () => {
      order.push("second started");
    });
    const done = preloadPages([first, second]);
    await Promise.resolve();
    expect(second).not.toHaveBeenCalled();
    finishFirst();
    await done;
    expect(order).toEqual(["first started", "first done", "second started"]);
  });

  it("goes on after a page that fails to load", async () => {
    const failing = vi.fn(async () => {
      throw new Error("chunk gone");
    });
    const next = vi.fn(async () => {});
    await expect(preloadPages([failing, next])).resolves.toBeUndefined();
    expect(next).toHaveBeenCalled();
  });
});

describe("preloadPagesWhenIdle", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for the browser to be idle", () => {
    let idle: (() => void) | undefined;
    vi.stubGlobal("requestIdleCallback", (callback: () => void) => {
      idle = callback;
      return 7;
    });
    vi.stubGlobal("cancelIdleCallback", vi.fn());
    const preload = vi.fn(async () => {});
    preloadPagesWhenIdle(preload);
    expect(preload).not.toHaveBeenCalled();
    idle?.();
    expect(preload).toHaveBeenCalledTimes(1);
  });

  it("can be cancelled before the browser is idle", () => {
    const cancel = vi.fn();
    vi.stubGlobal("requestIdleCallback", () => 7);
    vi.stubGlobal("cancelIdleCallback", cancel);
    preloadPagesWhenIdle(vi.fn(async () => {}))();
    expect(cancel).toHaveBeenCalledWith(7);
  });

  it("falls back to a short delay without requestIdleCallback", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    const preload = vi.fn(async () => {});
    const cancel = preloadPagesWhenIdle(preload);
    vi.advanceTimersByTime(1999);
    expect(preload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(preload).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("does nothing once cancelled during the delay", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    const preload = vi.fn(async () => {});
    preloadPagesWhenIdle(preload)();
    vi.advanceTimersByTime(5000);
    expect(preload).not.toHaveBeenCalled();
  });
});
