import type { KeyboardEvent } from "react";
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { rowHandlersAt, useListEditing } from "./useListEditing";

const newItem = () => "new";

function useEditedList(initial: string[]) {
  const [list, setList] = useState(initial);
  const editing = useListEditing(setList, newItem, list.length);
  return { list, editing };
}

const enterKey = (key = "Enter") => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, preventDefault: () => {} }) as unknown as KeyboardEvent;

describe("useListEditing", () => {
  it("changes, moves, reorders, removes and adds items", () => {
    const { result } = renderHook(() => useEditedList(["a", "b", "c"]));
    act(() => result.current.editing.change(0, "A"));
    act(() => result.current.editing.update(1, (item) => item.toUpperCase()));
    expect(result.current.list).toEqual(["A", "B", "c"]);
    act(() => result.current.editing.move(2, true));
    expect(result.current.list).toEqual(["A", "c", "B"]);
    act(() => result.current.editing.reorder(0, 2));
    expect(result.current.list).toEqual(["c", "B", "A"]);
    act(() => result.current.editing.remove(1));
    act(() => result.current.editing.add());
    expect(result.current.list).toEqual(["c", "A", "new"]);
  });

  it("adds a row on Enter in the last row only", () => {
    const { result } = renderHook(() => useEditedList(["a", "b"]));
    act(() => result.current.editing.enter(0, enterKey()));
    expect(result.current.list).toEqual(["a", "b"]);
    act(() => rowHandlersAt(1, result.current.editing).onEnter(enterKey()));
    expect(result.current.list).toEqual(["a", "b", "new"]);
  });

  it("keeps the handlers while the items change, and only Enter's when the count changes", () => {
    const { result } = renderHook(() => useEditedList(["a", "b"]));
    const before = result.current.editing;
    act(() => before.change(0, "x"));
    expect(result.current.editing).toBe(before);
    act(() => before.add());
    expect(result.current.editing.change).toBe(before.change);
    expect(result.current.editing.add).toBe(before.add);
    expect(result.current.editing.enter).not.toBe(before.enter);
  });
});
