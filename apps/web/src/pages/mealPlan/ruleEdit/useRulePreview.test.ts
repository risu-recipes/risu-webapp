import type { PreviewFilters } from "../utils/ruleForm";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRulePreview } from "./useRulePreview";

const mocks = vi.hoisted(() => ({ previewRule: vi.fn() }));

vi.mock("@/api/mealPlan", () => mocks);

const filters = (patch: Partial<PreviewFilters> = {}): PreviewFilters => ({ slotIds: ["d"], weekdays: [1], categoryIds: [], labelId: null, labelScope: "household", maxTotalMinutes: null, maxDifficulty: null, noRepeatDays: null, notCookedDays: null, diet: null, avoids: [], ignoreDietaryNeeds: false, includeDiscover: false, ...patch });

describe("useRulePreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.previewRule.mockResolvedValue({ matchCount: 7 });
  });

  it("is null until the count arrives", async () => {
    const { result } = renderHook(() => useRulePreview(filters()));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toBe(7));
  });

  it("keeps the last count while a new one loads, then follows the filters", async () => {
    const { result, rerender } = renderHook(({ value }) => useRulePreview(value), { initialProps: { value: filters() } });
    await waitFor(() => expect(result.current).toBe(7));
    mocks.previewRule.mockResolvedValue({ matchCount: 2 });
    rerender({ value: filters({ maxTotalMinutes: 20 }) });
    expect(result.current).toBe(7);
    await waitFor(() => expect(result.current).toBe(2), { timeout: 2000 });
    expect(mocks.previewRule).toHaveBeenLastCalledWith(expect.objectContaining({ maxTotalMinutes: 20 }), expect.anything());
  });

  it("keeps quiet when the call fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.previewRule.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useRulePreview(filters()));
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
