import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { useEntryActions } from "./useEntryActions";

const mocks = vi.hoisted(() => ({
  api: { addEntry: vi.fn(), deleteEntry: vi.fn(), fillPlan: vi.fn(), patchEntry: vi.fn(), rerollEntry: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../api/mealPlan", () => mocks.api);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const entry = { id: "e1" } as MealPlanEntry;
const place = { date: "2026-12-16", slotId: "dinner" };

describe("useEntryActions", () => {
  const reload = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const call of Object.values(mocks.api)) call.mockResolvedValue({ filled: 3 });
  });

  it("puts a recipe or a text into a slot and loads the plan again", async () => {
    const { result } = renderHook(() => useEntryActions(reload));
    await act(() => result.current.place(place, { recipeId: "r1" }));
    expect(mocks.api.addEntry).toHaveBeenCalledWith({ ...place, recipeId: "r1" });
    await act(() => result.current.place(place, { title: "Leftovers" }));
    expect(mocks.api.addEntry).toHaveBeenLastCalledWith({ ...place, title: "Leftovers" });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("explains a private recipe the household plan cannot take", async () => {
    mocks.api.addEntry.mockRejectedValue(new ApiRequestError(403, "recipe_not_shared", "Private recipe"));
    const { result } = renderHook(() => useEntryActions(reload));
    await act(() => result.current.place(place, { recipeId: "r1" }));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Only you can see this recipe. Set it to Household so everyone can see it.");
    expect(reload).not.toHaveBeenCalled();
  });

  it("moves, clears and says so when it fails", async () => {
    const { result } = renderHook(() => useEntryActions(reload));
    await act(() => result.current.move(entry, place));
    expect(mocks.api.patchEntry).toHaveBeenCalledWith("e1", place);
    expect(mocks.toast.success).toHaveBeenCalledWith("Moved");
    await act(() => result.current.clear(entry));
    expect(mocks.api.deleteEntry).toHaveBeenCalledWith("e1");
    mocks.api.deleteEntry.mockRejectedValue(new ApiRequestError(500, "internal", "x"));
    reload.mockClear();
    await act(() => result.current.clear(entry));
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("explains a re-roll without another recipe", async () => {
    mocks.api.rerollEntry.mockRejectedValue(new ApiRequestError(409, "conflict", "No other"));
    const { result } = renderHook(() => useEntryActions(reload));
    await act(() => result.current.reroll(entry));
    expect(mocks.toast.danger).toHaveBeenCalledWith("No other recipe matches the rules for this slot");
  });

  it("fills a range and tells how many meals it added", async () => {
    const { result } = renderHook(() => useEntryActions(reload));
    await act(() => result.current.fill({ from: "2026-12-16", to: "2026-12-20" }, true));
    expect(mocks.api.fillPlan).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-20", regenerate: true });
    expect(mocks.toast.success).toHaveBeenCalledWith("Added 3 meals");
  });
});
