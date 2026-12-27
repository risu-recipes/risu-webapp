import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDayChange } from "./useDayChange";

const MINUTE = 60_000;
const onChange = vi.fn();

describe("useDayChange", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date("2026-12-16T22:58:00Z") });
  });
  afterEach(() => vi.useRealTimers());

  it("tells once when a day starts in the time zone, whatever the device's is", () => {
    renderHook(() => useDayChange("Europe/Berlin", onChange));
    vi.advanceTimersByTime(2 * MINUTE);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MINUTE);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60 * MINUTE);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("notices a day that started while nobody looked, and stops with the page", () => {
    const { unmount } = renderHook(() => useDayChange("Europe/Berlin", onChange));
    vi.setSystemTime(new Date("2026-12-17T06:00:00Z"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(onChange).toHaveBeenCalledTimes(1);
    unmount();
    vi.advanceTimersByTime(48 * 60 * MINUTE);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("waits for a time zone", () => {
    renderHook(() => useDayChange(undefined, onChange));
    vi.advanceTimersByTime(24 * 60 * MINUTE);
    expect(onChange).not.toHaveBeenCalled();
  });
});
