import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playAlarm } from "../../../utils/cookTimers/alarm";
import { remainingMs } from "../../../utils/cookTimers/cookTimer";
import { getCookTimers } from "../../../utils/cookTimers/timerStorage";
import { useCookTimers } from "./useCookTimers";

vi.mock("../../../utils/cookTimers/alarm", () => ({ playAlarm: vi.fn(), unlockAlarm: vi.fn() }));

const T0 = new Date(2026, 11, 21, 18, 0).getTime();

const render = (startsOver = false) => renderHook(() => useCookTimers("r1", { startsOver }));
const left = (result: { current: ReturnType<typeof useCookTimers> }) => remainingMs(result.current.timers[0], result.current.now);

describe("useCookTimers", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    vi.mocked(playAlarm).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("counts down every second", () => {
    const { result } = render();
    act(() => result.current.start("s1", 600));
    expect(left(result)).toBe(600_000);
    act(() => vi.advanceTimersByTime(5000));
    expect(left(result)).toBe(595_000);
    expect(result.current.activeCount).toBe(1);
  });

  it("goes on after a reload with the time that passed taken off", () => {
    const first = render();
    act(() => first.result.current.start("s1", 600));
    first.unmount();
    vi.setSystemTime(T0 + 120_000);
    const { result } = render();
    expect(result.current.stateOf(result.current.timers[0])).toBe("running");
    expect(left(result)).toBe(480_000);
  });

  it("shows a timer that ended while the page was gone as missed, without a sound", () => {
    const first = render();
    act(() => first.result.current.start("s1", 60));
    first.unmount();
    vi.setSystemTime(T0 + 180_000);
    const { result } = render();
    expect(result.current.stateOf(result.current.timers[0])).toBe("missed");
    expect(result.current.activeCount).toBe(0);
    act(() => vi.advanceTimersByTime(3000));
    expect(playAlarm).not.toHaveBeenCalled();
  });

  it("rings when a timer ends while open, for about a minute", () => {
    const { result } = render();
    act(() => result.current.start("s1", 10));
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.stateOf(result.current.timers[0])).toBe("ringing");
    expect(playAlarm).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(30_000));
    const rang = vi.mocked(playAlarm).mock.calls.length;
    expect(rang).toBeGreaterThan(10);
    act(() => vi.advanceTimersByTime(60_000));
    const after = vi.mocked(playAlarm).mock.calls.length;
    act(() => vi.advanceTimersByTime(10_000));
    expect(vi.mocked(playAlarm).mock.calls.length).toBe(after);
    // It stays done until stopped
    expect(result.current.stateOf(result.current.timers[0])).toBe("ringing");
  });

  it("rings on time when the interval runs only now and then, as in a tab in the background", () => {
    const fakeSetInterval = globalThis.setInterval;
    const slowed = vi.spyOn(globalThis, "setInterval").mockImplementation(((handler: () => void, ms?: number) => fakeSetInterval(handler, Math.max(ms ?? 0, 90_000))) as typeof setInterval);
    try {
      const { result } = render();
      act(() => result.current.start("s1", 10));
      act(() => vi.advanceTimersByTime(10_000));
      expect(result.current.stateOf(result.current.timers[0])).toBe("ringing");
      expect(playAlarm).toHaveBeenCalled();
    } finally {
      slowed.mockRestore();
    }
  });

  it("rings for a minute from when the page first sees the timer up, not from when it ended", () => {
    const { result } = render();
    act(() => result.current.start("s1", 10));
    // The page slept: no timer ran until it shows again, 90 s after the timer ended
    vi.setSystemTime(T0 + 100_000);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current.stateOf(result.current.timers[0])).toBe("ringing");
    expect(playAlarm).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(50_000));
    const during = vi.mocked(playAlarm).mock.calls.length;
    act(() => vi.advanceTimersByTime(4000));
    expect(vi.mocked(playAlarm).mock.calls.length).toBeGreaterThan(during);
    act(() => vi.advanceTimersByTime(10_000));
    const after = vi.mocked(playAlarm).mock.calls.length;
    act(() => vi.advanceTimersByTime(10_000));
    expect(vi.mocked(playAlarm).mock.calls.length).toBe(after);
  });

  it("leaves out and drops the timers of steps the recipe no longer has", () => {
    const first = render();
    act(() => first.result.current.start("gone", 10));
    act(() => first.result.current.start("s1", 600));
    first.unmount();
    const { result } = renderHook(() => useCookTimers("r1", { stepIds: ["s1", "s2"] }));
    expect(result.current.timers.map((timer) => timer.stepId)).toEqual(["s1"]);
    expect(result.current.activeCount).toBe(1);
    act(() => vi.advanceTimersByTime(15_000));
    expect(playAlarm).not.toHaveBeenCalled();
    act(() => result.current.addMinute(result.current.timers[0].id));
    expect(getCookTimers("r1").map((timer) => timer.stepId)).toEqual(["s1"]);
  });

  it("stops ringing when stopped", () => {
    const { result } = render();
    act(() => result.current.start("s1", 10));
    act(() => vi.advanceTimersByTime(10_000));
    act(() => result.current.stop(result.current.timers[0].id));
    const calls = vi.mocked(playAlarm).mock.calls.length;
    act(() => vi.advanceTimersByTime(10_000));
    expect(vi.mocked(playAlarm).mock.calls.length).toBe(calls);
    expect(result.current.timers).toEqual([]);
  });

  it("pauses across a reload and resumes with what was left", () => {
    const first = render();
    act(() => first.result.current.start("s1", 600));
    act(() => vi.advanceTimersByTime(100_000));
    act(() => first.result.current.pause(first.result.current.timers[0].id));
    first.unmount();
    vi.setSystemTime(T0 + 1_000_000);
    const { result } = render();
    const id = result.current.timers[0].id;
    expect(result.current.stateOf(result.current.timers[0])).toBe("paused");
    expect(left(result)).toBe(500_000);
    act(() => result.current.resume(id));
    act(() => vi.advanceTimersByTime(1000));
    expect(left(result)).toBe(499_000);
  });

  it("adds a minute", () => {
    const { result } = render();
    act(() => result.current.start("s1", 600));
    act(() => result.current.addMinute(result.current.timers[0].id));
    expect(left(result)).toBe(660_000);
    expect(result.current.timers[0].totalSeconds).toBe(660);
  });

  it("runs a range up to its longer end in two steps once it rings", () => {
    const { result } = render();
    act(() => result.current.start("s1", 600, 900, 0));
    act(() => vi.advanceTimersByTime(600_000));
    act(() => result.current.extend(result.current.timers[0].id));
    expect(left(result)).toBe(150_000);
    act(() => vi.advanceTimersByTime(150_000));
    act(() => result.current.extend(result.current.timers[0].id));
    expect(left(result)).toBe(150_000);
    expect(result.current.timers[0].totalSeconds).toBe(900);
    act(() => vi.advanceTimersByTime(150_000));
    act(() => result.current.extend(result.current.timers[0].id));
    expect(left(result)).toBe(60_000);
  });

  it("drops the stored timers when the session starts over, and on clear", () => {
    const first = render();
    act(() => first.result.current.start("s1", 600));
    first.unmount();
    expect(render(true).result.current.timers).toEqual([]);
    const { result } = render();
    expect(result.current.timers).toEqual([]);
    act(() => result.current.start("s1", 600));
    act(() => result.current.clear());
    expect(localStorage.getItem("CookTimers")).toBeNull();
  });

  it("reads the time again when the page shows", () => {
    const { result } = render();
    act(() => result.current.start("s1", 600));
    vi.setSystemTime(T0 + 300_000);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(left(result)).toBe(300_000);
  });
});
