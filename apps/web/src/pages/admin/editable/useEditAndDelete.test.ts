import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useEditAndDelete } from "./useEditAndDelete";

describe("useEditAndDelete", () => {
  it("starts with nothing open", () => {
    const { result } = renderHook(() => useEditAndDelete<{ id: string }>());
    expect(result.current.editing).toBeUndefined();
    expect(result.current.isDeleteOpen).toBe(false);
  });

  it("opens the sheet for a new item (null) or an existing one, and closes it", () => {
    const { result } = renderHook(() => useEditAndDelete<{ id: string }>());
    act(() => result.current.startNew());
    expect(result.current.editing).toBeNull();
    act(() => result.current.edit({ id: "a" }));
    expect(result.current.editing).toEqual({ id: "a" });
    act(() => result.current.closeSheet());
    expect(result.current.editing).toBeUndefined();
  });

  it("swaps the sheet for the delete dialog and keeps the item while the dialog closes", () => {
    const { result } = renderHook(() => useEditAndDelete<{ id: string }>());
    act(() => result.current.edit({ id: "a" }));
    act(() => result.current.askDelete({ id: "a" }));
    expect(result.current.editing).toBeUndefined();
    expect(result.current.isDeleteOpen).toBe(true);
    expect(result.current.deleting).toEqual({ id: "a" });
    act(() => result.current.closeDelete());
    expect(result.current.isDeleteOpen).toBe(false);
    expect(result.current.deleting).toEqual({ id: "a" });
  });
});
