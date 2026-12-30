import type { FoodNamesList } from "@risu/shared/foods/foodApi";
import { testAmbiguous, testFoods, testHints } from "@risu/shared/foods/testFoods";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache, useFoodIndex } from "./useFoodIndex";

const mocks = vi.hoisted(() => ({ getFoodNames: vi.fn() }));

vi.mock("../api/foods", () => ({ getFoodNames: mocks.getFoodNames }));

const listOf = (count: number): FoodNamesList => ({
  foods: testFoods.slice(0, count).map((food) => ({ ...food, parent: null, image: null, aisle: "other", contains: null, uses: 0 })),
  ambiguous: testAmbiguous,
  hints: testHints,
});

describe("useFoodIndex", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    mocks.getFoodNames.mockReset();
    // A new object on every call, like a revalidated response
    mocks.getFoodNames.mockImplementation(async () => listOf(3));
  });

  it("loads the list once for several callers and builds its index", async () => {
    const first = renderHook(() => useFoodIndex());
    const second = renderHook(() => useFoodIndex());
    expect(first.result.current).toMatchObject({ foods: null, error: undefined });
    await waitFor(() => expect(first.result.current.foods?.foods).toHaveLength(3));
    await waitFor(() => expect(second.result.current.foods).toBe(first.result.current.foods));
    expect(first.result.current.foods?.byId.get(testFoods[0].id)?.id).toBe(testFoods[0].id);
    expect(mocks.getFoodNames).toHaveBeenCalledTimes(1);
  });

  it("shows the last list at once when mounted again, and keeps it while the list is the same", async () => {
    const first = renderHook(() => useFoodIndex());
    await waitFor(() => expect(first.result.current.foods).not.toBeNull());
    const foods = first.result.current.foods;
    first.unmount();

    const again = renderHook(() => useFoodIndex());
    expect(again.result.current.foods).toBe(foods);
    await waitFor(() => expect(mocks.getFoodNames).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(again.result.current.foods).toBe(foods);
  });

  it("replaces the list when it changed", async () => {
    const first = renderHook(() => useFoodIndex());
    await waitFor(() => expect(first.result.current.foods?.foods).toHaveLength(3));
    first.unmount();
    mocks.getFoodNames.mockImplementation(async () => listOf(4));
    const again = renderHook(() => useFoodIndex());
    expect(again.result.current.foods?.foods).toHaveLength(3);
    await waitFor(() => expect(again.result.current.foods?.foods).toHaveLength(4));
  });

  it("tells a failed first load, and tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getFoodNames.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useFoodIndex());
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.foods).toBeNull();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.foods?.foods).toHaveLength(3));
    expect(result.current.error).toBeUndefined();
  });
});
