import type { SelectedIds } from "./selectedIds";
import { useCallback, useEffect, useMemo, useState } from "react";
import { allToggled, areAllSelected, nothingSelected, toggled } from "./selectedIds";
import { useSelectingEntry } from "./useSelectingEntry";

export interface Selection<Item> {
  isSelecting: boolean;
  /** The selected items that are still there, whether the filter shows them or not */
  selected: Item[];
  isSelected: (id: string) => boolean;
  /** Every item the filter shows is selected */
  isAllSelected: boolean;
  /** Starts with nothing selected, or with one item */
  start: (id?: string) => void;
  end: () => void;
  /** Stays the same function, so a tap draws only the row it is on */
  toggle: (id: string) => void;
  /** Selects all items the filter shows, or none when they all are */
  toggleAll: () => void;
}

/** Selecting several items of a list. `shown` is what the filter leaves of `items`, the ones not drawn yet included. */
export function useSelection<Item extends { id: string }>(items: Item[], shown: Item[], isEnabled: boolean): Selection<Item> {
  const entry = useSelectingEntry(isEnabled);
  const { id: selectionId, end } = entry;
  // With the id of its selection, so an earlier one never shows in the next
  const [chosen, setChosen] = useState<{ selectionId: string; ids: SelectedIds } | null>(null);
  const ids = chosen && chosen.selectionId === selectionId ? chosen.ids : nothingSelected;

  const change = useCallback(
    (update: (ids: SelectedIds) => SelectedIds) => {
      if (selectionId === undefined) return;
      setChosen((current) => ({ selectionId, ids: update(current?.selectionId === selectionId ? current.ids : nothingSelected) }));
    },
    [selectionId]
  );
  const toggle = useCallback((id: string) => change((current) => toggled(current, id)), [change]);

  const start = (id?: string) => {
    const newId = entry.start();
    if (newId) setChosen({ selectionId: newId, ids: new Set(id ? [id] : []) });
  };

  const isSelecting = selectionId !== undefined;
  useEffect(() => {
    if (!isSelecting) return;
    // A sheet or a menu that closes with Escape keeps the key to itself
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && end();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSelecting, end]);

  const selected = useMemo(() => (ids.size === 0 ? [] : items.filter((item) => ids.has(item.id))), [items, ids]);
  const shownIds = useMemo(() => shown.map((item) => item.id), [shown]);
  return {
    isSelecting,
    selected,
    isSelected: (id) => ids.has(id),
    isAllSelected: areAllSelected(ids, shownIds),
    start,
    end,
    toggle,
    toggleAll: () => change((current) => allToggled(current, shownIds)),
  };
}
