import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePlanNavigation } from "./usePlanNavigation";

describe("usePlanNavigation", () => {
  it("starts on the week of today", () => {
    const { result } = renderHook(() => usePlanNavigation("2026-12-16"));
    expect(result.current.view).toBe("week");
    expect(result.current.range).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("steps through weeks and jumps back to today", () => {
    const { result } = renderHook(() => usePlanNavigation("2026-12-16"));
    act(() => result.current.next());
    expect(result.current.range.from).toBe("2026-12-21");
    act(() => result.current.previous());
    act(() => result.current.previous());
    expect(result.current.range.from).toBe("2026-12-07");
    act(() => result.current.goToToday("2026-12-16"));
    expect(result.current.range.from).toBe("2026-12-14");
  });

  it("steps through months and keeps the picked day while it is in the month", () => {
    const { result } = renderHook(() => usePlanNavigation("2026-12-16"));
    act(() => result.current.setView("month"));
    expect(result.current.range).toEqual({ from: "2026-11-30", to: "2027-01-03" });
    expect(result.current.selectedDate).toBe("2026-12-16");
    act(() => result.current.selectDate("2026-12-20"));
    expect(result.current.selectedDate).toBe("2026-12-20");
    act(() => result.current.next());
    expect(result.current.selectedDate).toBe("2027-01-01");
    act(() => result.current.previous());
    expect(result.current.selectedDate).toBe("2026-12-20");
  });
});
