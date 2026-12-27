import type { MealPlanView } from "@risu/shared/mealPlan";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMealPlan } from "./useMealPlan";

const mocks = vi.hoisted(() => ({ getMealPlan: vi.fn(), live: { mealPlan: 0 } }));

vi.mock("@/api/mealPlan", () => ({ getMealPlan: mocks.getMealPlan }));
vi.mock("@/contexts/liveContext", () => ({ useLive: () => mocks.live }));

const plan = { id: "plan1" };
/** What the API answers for a range: one entry on its first day */
const answer = (from: string, to: string) => ({ plan, from, to, entries: [{ id: from }] }) as unknown as MealPlanView;
const range = { from: "2026-12-14", to: "2026-12-20" };

describe("useMealPlan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live.mealPlan = 0;
    mocks.getMealPlan.mockImplementation((from: string, to: string) => Promise.resolve(answer(from, to)));
  });

  it("loads the range and loads it again on reload", async () => {
    const { result } = renderHook(() => useMealPlan(range));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.view).toEqual(answer(range.from, range.to)));
    expect(mocks.getMealPlan).toHaveBeenCalledWith("2026-12-14", "2026-12-20");
    act(() => result.current.reload());
    await waitFor(() => expect(mocks.getMealPlan).toHaveBeenCalledTimes(2));
    expect(result.current.view).toEqual(answer(range.from, range.to));
  });

  it("loads again when the plan changed on another device", async () => {
    const { result, rerender } = renderHook(() => useMealPlan(range));
    await waitFor(() => expect(result.current.view).toEqual(answer(range.from, range.to)));
    mocks.live.mealPlan = 1;
    rerender();
    await waitFor(() => expect(mocks.getMealPlan).toHaveBeenCalledTimes(2));
  });

  it("reports a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getMealPlan.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useMealPlan(range));
    await waitFor(() => expect(result.current.error).toBeDefined());
  });

  it("keeps the days it has while more load, and says which they are", async () => {
    const { result, rerender } = renderHook((props) => useMealPlan(props), { initialProps: range });
    await waitFor(() => expect(result.current.view).toBeDefined());
    rerender({ ...range, to: "2027-01-03" });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.view).toMatchObject(range);
    await waitFor(() => expect(result.current.view).toMatchObject({ from: "2026-12-14", to: "2027-01-03" }));
  });

  it("keeps the days it has when the next ones fail, and gets them with a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result, rerender } = renderHook((props) => useMealPlan(props), { initialProps: range });
    await waitFor(() => expect(result.current.view).toBeDefined());
    mocks.getMealPlan.mockRejectedValueOnce(new Error("down"));
    rerender({ ...range, to: "2027-01-03" });
    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.view).toMatchObject(range);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.view?.to).toBe("2027-01-03"));
    expect(result.current.error).toBeUndefined();
  });

  it("asks in parts for more days than the API takes at once", async () => {
    const { result } = renderHook(() => useMealPlan({ from: "2026-12-14", to: "2027-03-14" }));
    await waitFor(() => expect(result.current.view).toBeDefined());
    expect(mocks.getMealPlan.mock.calls).toEqual([["2026-12-14", "2027-02-13"], ["2027-02-14", "2027-03-14"]]);
    expect(result.current.view).toMatchObject({ plan, from: "2026-12-14", to: "2027-03-14", entries: [{ id: "2026-12-14" }, { id: "2027-02-14" }] });
  });
});
