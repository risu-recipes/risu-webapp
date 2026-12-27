import type { KeyboardEvent } from "react";
import { useCallback, useMemo } from "react";
import { moveAt, moveTo, removeAt, replaceAt, updateAt } from "@/utils/listOps";
import { handleRowEnter } from "./editorInput";

/** Applies to the list as of the change */
export type ListChange<T> = (change: (list: T[]) => T[]) => void;

/** Handlers take an index and act on the latest list, so they are shared and unchanged items skip rendering */
export interface ListEditing<T> {
  change: (index: number, item: T) => void;
  update: (index: number, change: (item: T) => T) => void;
  move: (index: number, up: boolean) => void;
  remove: (index: number) => void;
  reorder: (from: number, to: number) => void;
  add: () => void;
  /** Enter in a row's field adds a row at the end (see `handleRowEnter`) */
  enter: (index: number, e: KeyboardEvent) => void;
}

/**
 * `setList` must keep its identity; only `enter` changes with `count`. `onAdded` runs after adding
 * (`useFocusAfter`).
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

export type RowEditing<T> = Pick<ListEditing<T>, "change" | "move" | "remove" | "enter">;

export function rowHandlersAt<T>(index: number, { change, move, remove, enter }: RowEditing<T>) {
  return {
    onChange: (item: T) => change(index, item),
    onMove: (up: boolean) => move(index, up),
    onRemove: () => remove(index),
    onEnter: (e: KeyboardEvent) => enter(index, e),
  };
}
