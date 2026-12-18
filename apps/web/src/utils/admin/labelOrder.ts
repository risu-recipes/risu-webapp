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
