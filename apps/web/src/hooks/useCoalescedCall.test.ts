import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCoalescedCall } from "./useCoalescedCall";

describe("useCoalescedCall", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("calls once after a pause", () => {
    const call = vi.fn();
    const { result } = renderHook(() => useCoalescedCall(call));
    result.current();
    vi.advanceTimersByTime(499);
    result.current();
    vi.advanceTimersByTime(499);
    expect(call).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("does not wait longer than the limit while more keep coming, and starts over afterwards", () => {
    const call = vi.fn();
    const { result } = renderHook(() => useCoalescedCall(call));
    for (let elapsed = 0; elapsed < 5000; elapsed += 100) {
      result.current();
      vi.advanceTimersByTime(100);
    }
    expect(call).toHaveBeenCalledTimes(1);
    result.current();
    vi.advanceTimersByTime(500);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("calls the newest function, and nothing after unmounting", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender, unmount } = renderHook(({ call }) => useCoalescedCall(call), { initialProps: { call: first } });
    result.current();
    rerender({ call: second });
    vi.advanceTimersByTime(500);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    result.current();
    unmount();
    vi.advanceTimersByTime(5000);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
