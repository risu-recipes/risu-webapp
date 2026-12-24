import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Fake sentinel whose release listeners can be fired like the browser does. */
function createSentinel() {
  const listeners: Array<() => void> = [];
  const sentinel = {
    released: false,
    release: vi.fn(() => Promise.resolve()),
    addEventListener: (_: string, cb: () => void) => listeners.push(cb),
    fireRelease: () => {
      sentinel.released = true;
      listeners.forEach((cb) => cb());
    },
  };
  return sentinel;
}

// isSupported is read when the module loads, so import it after setting up navigator
async function loadHook(wakeLock?: { request: ReturnType<typeof vi.fn> }) {
  vi.resetModules();
  if (wakeLock) {
    Object.defineProperty(navigator, "wakeLock", { value: wakeLock, configurable: true });
  }
  return (await import("./useWakeLock")).useWakeLock;
}

const setVisibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("useWakeLock", () => {
  beforeEach(() => setVisibility("visible"));
  afterEach(() => {
    delete (navigator as { wakeLock?: unknown }).wakeLock;
  });

  it("requests a screen lock while enabled", async () => {
    const sentinel = createSentinel();
    const request = vi.fn().mockResolvedValue(sentinel);
    const useWakeLock = await loadHook({ request });
    const { result } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(request).toHaveBeenCalledWith("screen");
    expect(result.current).toEqual({ isSupported: true, isActive: true });
  });

  it("does not request a lock while disabled", async () => {
    const request = vi.fn();
    const useWakeLock = await loadHook({ request });
    const { result } = renderHook(() => useWakeLock(false));
    await act(async () => {});
    expect(request).not.toHaveBeenCalled();
    expect(result.current.isActive).toBe(false);
  });

  it("requests the lock again when the page becomes visible", async () => {
    const first = createSentinel();
    const request = vi.fn().mockResolvedValueOnce(first).mockResolvedValue(createSentinel());
    const useWakeLock = await loadHook({ request });
    renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => {
      setVisibility("hidden");
      first.fireRelease();
    });
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility("visible"));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not take a second lock while one is held or still pending", async () => {
    let resolve: (value: unknown) => void = () => {};
    const sentinel = createSentinel();
    const request = vi.fn(() => new Promise((r) => (resolve = r)));
    const useWakeLock = await loadHook({ request });
    const { unmount } = renderHook(() => useWakeLock(true));
    await act(async () => setVisibility("visible"));
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => resolve(sentinel));
    await act(async () => setVisibility("visible"));
    expect(request).toHaveBeenCalledTimes(1);
    unmount();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it("is inactive once the browser releases the lock", async () => {
    const sentinel = createSentinel();
    const useWakeLock = await loadHook({ request: vi.fn().mockResolvedValue(sentinel) });
    const { result } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    act(() => sentinel.fireRelease());
    expect(result.current.isActive).toBe(false);
  });

  it("releases the lock and stops listening on cleanup", async () => {
    const sentinel = createSentinel();
    const request = vi.fn().mockResolvedValue(sentinel);
    const useWakeLock = await loadHook({ request });
    const { unmount } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    unmount();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("releases a lock that arrives after cleanup", async () => {
    const sentinel = createSentinel();
    let resolve: (value: unknown) => void = () => {};
    const request = vi.fn(() => new Promise((r) => (resolve = r)));
    const useWakeLock = await loadHook({ request });
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    await act(async () => resolve(sentinel));
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it("logs a rejected request instead of throwing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const useWakeLock = await loadHook({ request: vi.fn().mockRejectedValue(new Error("denied")) });
    const { result } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(error).toHaveBeenCalled();
    expect(result.current.isActive).toBe(false);
  });

  it("reports unsupported browsers", async () => {
    const useWakeLock = await loadHook();
    const { result } = renderHook(() => useWakeLock(true));
    expect(result.current).toEqual({ isSupported: false, isActive: false });
  });
});
