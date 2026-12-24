import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRecipeView } from "./useRecipeView";

describe("useRecipeView", () => {
  beforeEach(() => localStorage.clear());

  it("starts with the list and remembers the choice for every page", () => {
    const { result, unmount } = renderHook(() => useRecipeView());
    expect(result.current[0]).toBe("list");
    act(() => result.current[1]("cards"));
    expect(result.current[0]).toBe("cards");
    unmount();
    expect(renderHook(() => useRecipeView()).result.current[0]).toBe("cards");
  });

  it("works without storage and with a value it does not know", () => {
    localStorage.setItem("risu.recipeView", "table");
    const { result } = renderHook(() => useRecipeView());
    expect(result.current[0]).toBe("list");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    act(() => result.current[1]("cards"));
    expect(result.current[0]).toBe("cards");
    setItem.mockRestore();
  });
});
