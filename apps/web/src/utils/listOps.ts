/** Immutable list helpers. */

export function replaceAt<T>(list: T[], index: number, item: T): T[] {
  return list.map((existing, i) => (i === index ? item : existing));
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
