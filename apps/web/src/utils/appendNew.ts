/** The items loaded so far followed by the next page; one that moved to the next page meanwhile is not shown twice */
export function appendNew<T extends { id: string }>(current: T[], next: T[]): T[] {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...next.filter((item) => !seen.has(item.id))];
}
