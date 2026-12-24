import type { KeyboardEvent } from "react";
import { useCallback, useMemo } from "react";
import { moveAt, moveTo, removeAt, replaceAt, updateAt } from "../../../utils/listOps";
import { handleRowEnter } from "./editorInput";

/** Changes a list from its value at the time the change applies */
export type ListChange<T> = (change: (list: T[]) => T[]) => void;

/**
 * How a list of the editor (groups, or the rows of a group) is edited. Every handler takes the item's index and works
 * on the list as it is when the change applies, so the same functions serve every item and an unchanged item skips
 * rendering.
 */
export interface ListEditing<T> {
  change: (index: number, item: T) => void;
  update: (index: number, change: (item: T) => T) => void;
  move: (index: number, up: boolean) => void;
  remove: (index: number) => void;
  /** A drop of the sortable list */
  reorder: (from: number, to: number) => void;
  add: () => void;
  /** Enter in a row's field: adds a row after the last one (see `handleRowEnter`) */
  enter: (index: number, e: KeyboardEvent) => void;
}

/**
 * Handlers for editing a list through `setList`, which must keep its identity. They stay the same while `setList`
 * does; only `enter` changes with `count`, the number of items. `onAdded` runs right after an item was added, to
 * move the focus there (see `useFocusAfter`).
 */
export function useListEditing<T>(setList: ListChange<T>, newItem: () => T, count = 0, onAdded?: () => void): ListEditing<T> {
  const add = useCallback(() => {
    const added = newItem();
    setList((list) => [...list, added]);
    onAdded?.();
  }, [setList, newItem, onAdded]);
  const enter = useCallback((index: number, e: KeyboardEvent) => handleRowEnter(e, index === count - 1, add), [count, add]);
  const edits = useMemo((): Omit<ListEditing<T>, "add" | "enter"> => ({
    change: (index, item) => setList((list) => replaceAt(list, index, item)),
    update: (index, change) => setList((list) => updateAt(list, index, change)),
    move: (index, up) => setList((list) => moveAt(list, index, up)),
    remove: (index) => setList((list) => removeAt(list, index)),
    reorder: (from, to) => setList((list) => moveTo(list, from, to)),
  }), [setList]);
  return useMemo(() => ({ ...edits, add, enter }), [edits, add, enter]);
}

/** What a row gets of its list's handlers */
export type RowEditing<T> = Pick<ListEditing<T>, "change" | "move" | "remove" | "enter">;

/** A row's handlers bound to its index */
export function rowHandlersAt<T>(index: number, { change, move, remove, enter }: RowEditing<T>) {
  return {
    onChange: (item: T) => change(index, item),
    onMove: (up: boolean) => move(index, up),
    onRemove: () => remove(index),
    onEnter: (e: KeyboardEvent) => enter(index, e),
  };
}
