import type { PlanView } from "@risu/shared/user";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePlanNavigation } from "./usePlanNavigation";

describe("usePlanNavigation", () => {
  it("starts on the week of today", () => {
    const { result } = renderHook(() => usePlanNavigation("week", "2026-12-16"));
    expect(result.current.range).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("steps through weeks and jumps back to today", () => {
    const { result } = renderHook(() => usePlanNavigation("week", "2026-12-16"));
    act(() => result.current.next());
    expect(result.current.range.from).toBe("2026-12-21");
    act(() => result.current.previous());
    act(() => result.current.previous());
    expect(result.current.range.from).toBe("2026-12-07");
    act(() => result.current.goToToday("2026-12-16"));
    expect(result.current.range.from).toBe("2026-12-14");
  });

  it("steps through months and keeps the picked day while it is in the month", () => {
    const { result, rerender } = renderHook(({ view }: { view: PlanView }) => usePlanNavigation(view, "2026-12-16"), { initialProps: { view: "week" } });
    rerender({ view: "month" });
    expect(result.current.range).toEqual({ from: "2026-11-30", to: "2027-01-03" });
    expect(result.current.selectedDate).toBe("2026-12-16");
    act(() => result.current.selectDate("2026-12-20"));
    expect(result.current.selectedDate).toBe("2026-12-20");
    act(() => result.current.next());
    expect(result.current.selectedDate).toBe("2027-01-01");
    act(() => result.current.previous());
    expect(result.current.selectedDate).toBe("2026-12-20");
  });

  it("moves to the week of the plan's today when the device's date is in another week", () => {
    // Monday on the device, still Sunday in the account's zone
    const { result, rerender } = renderHook(({ planToday }: { planToday?: string }) => usePlanNavigation("week", "2026-12-21", planToday), { initialProps: {} });
    expect(result.current.range.from).toBe("2026-12-21");
    rerender({ planToday: "2026-12-20" });
    expect(result.current.range).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(result.current.anchor).toBe("2026-12-20");
  });

  it("stays where the person stepped to when the plan's today changes", () => {
    const { result, rerender } = renderHook(({ planToday }: { planToday?: string }) => usePlanNavigation("week", "2026-12-21", planToday), { initialProps: { planToday: "2026-12-21" } });
    act(() => result.current.next());
    rerender({ planToday: "2026-12-20" });
    expect(result.current.range.from).toBe("2026-12-28");
  });

  it("keeps a day the person picked when the plan's today changes", () => {
    const { result, rerender } = renderHook(({ planToday }: { planToday?: string }) => usePlanNavigation("month", "2026-12-16", planToday), { initialProps: { planToday: "2026-12-16" } });
    act(() => result.current.selectDate("2026-12-24"));
    rerender({ planToday: "2026-12-17" });
    expect(result.current.selectedDate).toBe("2026-12-24");
  });
});
