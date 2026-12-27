import type { FC, PropsWithChildren } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { usePlanMonth } from "./usePlanMonth";

const at = (key: string): FC<PropsWithChildren> => ({ children }) => <MemoryRouter initialEntries={[{ pathname: "/meal-plan", key }]}>{children}</MemoryRouter>;
const render = (today = "2026-12-16", key = "a") => renderHook(({ today }) => usePlanMonth(today), { initialProps: { today }, wrapper: at(key) });

describe("usePlanMonth", () => {
  beforeEach(() => sessionStorage.clear());

  it("starts with today in its month", () => {
    const { result } = render();
    expect(result.current).toMatchObject({ shown: "2026-12-16", selectedDate: "2026-12-16" });
  });

  it("picks the first day of another month, and the picked day again in its own", () => {
    const { result } = render();
    act(() => result.current.pick("2026-12-20"));
    act(() => result.current.showMonthOf("2027-01-16"));
    expect(result.current.selectedDate).toBe("2027-01-01");
    act(() => result.current.showMonthOf("2026-12-16"));
    expect(result.current.selectedDate).toBe("2026-12-20");
  });

  it("falls back to today when the picked day is in another month", () => {
    const { result } = render();
    act(() => result.current.showMonthOf("2026-11-16"));
    act(() => result.current.pick("2026-11-03"));
    act(() => result.current.showMonthOf("2026-12-16"));
    expect(result.current.selectedDate).toBe("2026-12-16");
  });

  it("shows the picked day again on the way back from its recipe, and starts over on a new visit", () => {
    const first = render();
    act(() => first.result.current.showMonthOf("2026-10-16"));
    act(() => first.result.current.pick("2026-10-03"));
    first.unmount();
    expect(render().result.current).toMatchObject({ shown: "2026-10-16", selectedDate: "2026-10-03" });
    expect(render("2026-12-16", "b").result.current).toMatchObject({ shown: "2026-12-16", selectedDate: "2026-12-16" });
  });

  it("follows today until the person turned the page or picked a day", () => {
    // The first of the month on the device, still the last of the month before in the plan's zone
    const { result, rerender } = render("2027-01-01");
    rerender({ today: "2026-12-31" });
    expect(result.current).toMatchObject({ shown: "2026-12-31", selectedDate: "2026-12-31" });
    act(() => result.current.showMonthOf("2026-11-30"));
    act(() => result.current.pick("2026-11-20"));
    rerender({ today: "2027-01-01" });
    expect(result.current).toMatchObject({ shown: "2026-11-30", selectedDate: "2026-11-20" });
  });
});
