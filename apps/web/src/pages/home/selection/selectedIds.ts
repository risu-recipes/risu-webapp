export type SelectedIds = ReadonlySet<string>;

export const nothingSelected: SelectedIds = new Set();

/** The selection after a tap on a recipe */
export function toggled(ids: SelectedIds, id: string): SelectedIds {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}

export function areAllSelected(ids: SelectedIds, shownIds: string[]): boolean {
  return shownIds.length > 0 && shownIds.every((id) => ids.has(id));
}

/** The selection after "Select all": what the filter hides stays selected. The button is "Select none" once all are, and that means none */
export function allToggled(ids: SelectedIds, shownIds: string[]): SelectedIds {
  return areAllSelected(ids, shownIds) ? nothingSelected : new Set([...ids, ...shownIds]);
}
