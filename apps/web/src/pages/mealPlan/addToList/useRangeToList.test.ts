import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRangeToList } from "./useRangeToList";

const mocks = vi.hoisted(() => ({ api: { getMealPlan: vi.fn(), addRangeToList: vi.fn() }, toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@/api/mealPlan", () => mocks.api);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const entry = (id: string, date: string, recipeId: string): MealPlanEntry => ({
  unsuitableFor: [],
  id,
  date,
  slotId: "dinner",
  title: recipeId,
  recipeId,
  copy: null,
  available: true,
  recipe: { title: recipeId, totalTime: 0, difficulty: 1, servings: 4, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [] },
  servings: null,
  note: "",
  source: { type: "manual", ruleId: null, ruleName: null },
  addedBy: null,
});

const range = { from: "2026-12-14", to: "2026-12-20" };

describe("useRangeToList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.api.getMealPlan.mockResolvedValue({ entries: [entry("e1", "2026-12-15", "a"), entry("e2", "2026-12-16", "b")] });
    mocks.api.addRangeToList.mockResolvedValue({ list: {}, added: [], skipped: [] });
  });

  it("lists the recipes planned in the range", async () => {
    const { result } = renderHook(() => useRangeToList(range));
    await waitFor(() => expect(result.current.recipes).toHaveLength(2));
    expect(mocks.api.getMealPlan).toHaveBeenCalledWith("2026-12-14", "2026-12-20");
  });

  it("sends the range and only the servings that were changed", async () => {
    const { result } = renderHook(() => useRangeToList(range));
    await waitFor(() => expect(result.current.recipes).toHaveLength(2));
    act(() => result.current.setServings("b", 6));
    expect(result.current.servingsOf("b", 4)).toBe(6);
    await act(() => result.current.submit());
    expect(mocks.api.addRangeToList).toHaveBeenCalledWith({ from: "2026-12-14", to: "2026-12-20", servings: [{ recipeId: "b", servings: 6 }] });
    expect(result.current.result).not.toBeNull();
  });

  it("does not ask for an invalid range", async () => {
    const { result } = renderHook(() => useRangeToList(range));
    await waitFor(() => expect(result.current.recipes).toHaveLength(2));
    mocks.api.getMealPlan.mockClear();
    act(() => result.current.setTo("2026-12-01"));
    expect(result.current.isValid).toBe(false);
    await waitFor(() => expect(result.current.recipes).toHaveLength(0));
    expect(mocks.api.getMealPlan).not.toHaveBeenCalled();
  });

  it("tells when adding failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.addRangeToList.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useRangeToList(range));
    await act(async () => expect(await result.current.submit()).toBe(false));
    expect(result.current.result).toBeNull();
  });
});
