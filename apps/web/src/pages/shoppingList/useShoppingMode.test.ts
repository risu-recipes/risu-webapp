import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { SHOPPING_MODE_KEY, useShoppingMode } from "./useShoppingMode";

describe("useShoppingMode", () => {
  beforeEach(() => localStorage.clear());

  it("starts with one group per recipe", () => {
    expect(renderHook(() => useShoppingMode()).result.current.mode).toBe("recipes");
  });

  it("keeps the choice on this device", () => {
    const { result } = renderHook(() => useShoppingMode());
    act(() => result.current.setMode("merged"));
    expect(result.current.mode).toBe("merged");
    expect(localStorage.getItem(SHOPPING_MODE_KEY)).toBe("merged");
    expect(renderHook(() => useShoppingMode()).result.current.mode).toBe("merged");
  });

  it("ignores a stored value it does not know", () => {
    localStorage.setItem(SHOPPING_MODE_KEY, "grid");
    expect(renderHook(() => useShoppingMode()).result.current.mode).toBe("recipes");
  });
});
