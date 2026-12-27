export type SelectedIds = ReadonlySet<string>;

export const nothingSelected: SelectedIds = new Set();

export function toggled(ids: SelectedIds, id: string): SelectedIds {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}

export function areAllSelected(ids: SelectedIds, shownIds: string[]): boolean {
  return shownIds.length > 0 && shownIds.every((id) => ids.has(id));
}

/**
 * Items hidden by the filter stay selected. Once all are selected the button is "Select none", which clears
 * those too.
 */
export function allToggled(ids: SelectedIds, shownIds: string[]): SelectedIds {
  return areAllSelected(ids, shownIds) ? nothingSelected : new Set([...ids, ...shownIds]);
}
