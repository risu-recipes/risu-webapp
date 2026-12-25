import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LATE_AFTER_MS, UNCHANGED_AFTER, useRestoring } from "./useRestoring";

const getMe = vi.hoisted(() => vi.fn());
vi.mock("@/api/me", () => ({ getMe }));

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useRestoring", () => {
  const assign = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.stubGlobal("location", { assign });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("goes to the login once the server is back and no longer knows the session", async () => {
    getMe.mockResolvedValueOnce({ id: "u" }).mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(null);
    renderHook(() => useRestoring());
    await wait(2000);
    expect(assign).not.toHaveBeenCalled();
    await wait(1000);
    expect(assign).toHaveBeenCalledWith("/login?returnTo=%2Fadmin%2Fbackups");
    await wait(5000);
    expect(getMe).toHaveBeenCalledTimes(3);
  });

  it("says when it takes long, and still goes on", async () => {
    getMe.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useRestoring());
    await wait(LATE_AFTER_MS - 1000);
    expect(result.current).toBe("waiting");
    await wait(1000);
    expect(result.current).toBe("late");
    getMe.mockResolvedValue(null);
    await wait(1000);
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it("says so when the server keeps answering as before, until it does not", async () => {
    getMe.mockResolvedValue({ id: "u" });
    const { result } = renderHook(() => useRestoring());
    await wait((UNCHANGED_AFTER - 1) * 1000);
    expect(result.current).toBe("waiting");
    await wait(1000);
    expect(result.current).toBe("unchanged");
    // It restarts after all
    getMe.mockRejectedValue(new Error("network"));
    await wait(1000);
    expect(result.current).toBe("waiting");
  });

  it("stops asking when the page is left", async () => {
    getMe.mockResolvedValue({ id: "u" });
    const { unmount } = renderHook(() => useRestoring());
    unmount();
    await wait(5000);
    expect(getMe).not.toHaveBeenCalled();
  });
});
