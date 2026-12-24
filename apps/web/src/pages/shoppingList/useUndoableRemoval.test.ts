import type { ShoppingRemoved } from "@risu/shared/shopping";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isEmptyRemoval, useUndoableRemoval } from "./useUndoableRemoval";

const mocks = vi.hoisted(() => ({ toast: Object.assign(vi.fn(() => "toast-1"), { close: vi.fn() }) }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const item = { id: "m1", listRecipeId: null, ingredientId: null, name: "Milk", amount: null, unit: "", scales: false, checked: false, position: 0 };
const removed: ShoppingRemoved = { recipes: [], items: [item] };

describe("useUndoableRemoval", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows a toast whose Undo restores what was removed and closes it", async () => {
    const restore = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useUndoableRemoval(restore));
    await result.current(Promise.resolve(removed), "Removed Milk");

    const [message, options] = mocks.toast.mock.calls[0] as unknown as [string, { actionProps: { "aria-label": string; "onPress": () => void } }];
    expect(message).toBe("Removed Milk");
    expect(options.actionProps["aria-label"]).toBe("Undo");
    options.actionProps.onPress();
    expect(restore).toHaveBeenCalledWith(removed);
    expect(mocks.toast.close).toHaveBeenCalledWith("toast-1");
  });

  it("shows nothing when removing failed or took nothing out", async () => {
    const { result } = renderHook(() => useUndoableRemoval(vi.fn()));
    await result.current(Promise.resolve(null), "Removed");
    await result.current(Promise.resolve({ recipes: [], items: [] }), "Cleared");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("knows an empty removal", () => {
    expect(isEmptyRemoval({ recipes: [], items: [] })).toBe(true);
    expect(isEmptyRemoval(removed)).toBe(false);
  });
});
