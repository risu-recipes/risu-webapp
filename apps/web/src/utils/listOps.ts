/** Immutable list helpers. */

export function replaceAt<T>(list: T[], index: number, item: T): T[] {
  return list.map((existing, i) => (i === index ? item : existing));
}

/** The item at `index` replaced by what `change` makes of it; the list as it is when there is no such item. */
export function updateAt<T>(list: T[], index: number, change: (item: T) => T): T[] {
  if (index < 0 || index >= list.length) return list;
  return list.map((existing, i) => (i === index ? change(existing) : existing));
}

export function removeAt<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

/** Swaps the item with its neighbour; out-of-range moves return the list unchanged. */
export function moveAt<T>(list: T[], index: number, up: boolean): T[] {
  const target = index + (up ? -1 : 1);
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return list;
  }
  const next = list.slice();
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export type MoveDirection = "up" | "down";

/** The ids with `id` one place earlier or later; unchanged at the ends or for an unknown id */
export function moveId(ids: string[], id: string, direction: MoveDirection): string[] {
  return moveAt(ids, ids.indexOf(id), direction === "up");
}

/** The item at `from` moved to index `to`, the ones between shifting by one; an out-of-range index returns the list unchanged. */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) {
    return list;
  }
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** The ids with `id` moved to index `to`; unchanged for an unknown id or an index out of range */
export function moveIdTo(ids: string[], id: string, to: number): string[] {
  return moveTo(ids, ids.indexOf(id), to);
}
