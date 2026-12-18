import type { MealPlanView } from "@risu/shared/mealPlan";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMealPlan } from "./useMealPlan";

const mocks = vi.hoisted(() => ({ getMealPlan: vi.fn(), live: { mealPlan: 0 } }));

vi.mock("../../api/mealPlan", () => ({ getMealPlan: mocks.getMealPlan }));
vi.mock("../../contexts/liveContext", () => ({ useLive: () => mocks.live }));

const view = { entries: [] } as unknown as MealPlanView;
const range = { from: "2026-12-14", to: "2026-12-20" };

describe("useMealPlan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live.mealPlan = 0;
    mocks.getMealPlan.mockResolvedValue(view);
  });

  it("loads the range and loads it again on reload", async () => {
    const { result } = renderHook(() => useMealPlan(range));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.view).toBe(view));
    expect(mocks.getMealPlan).toHaveBeenCalledWith("2026-12-14", "2026-12-20");
    act(() => result.current.reload());
    await waitFor(() => expect(mocks.getMealPlan).toHaveBeenCalledTimes(2));
    expect(result.current.view).toBe(view);
  });

  it("loads again when the plan changed on another device", async () => {
    const { result, rerender } = renderHook(() => useMealPlan(range));
    await waitFor(() => expect(result.current.view).toBe(view));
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
});
