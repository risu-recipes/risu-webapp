export type MoveDirection = "up" | "down";

/** The ids with `id` one place earlier or later; unchanged at the ends or for an unknown id */
export function moveId(ids: string[], id: string, direction: MoveDirection): string[] {
  const from = ids.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** The items in the order of `ids`; items missing from it keep their relative order at the end */
export function inOrder<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return [...items].sort((a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length));
}
