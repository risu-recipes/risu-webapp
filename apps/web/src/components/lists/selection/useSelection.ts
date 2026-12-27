import type { SelectedIds } from "./selectedIds";
import { useCallback, useEffect, useMemo, useState } from "react";
import { allToggled, areAllSelected, nothingSelected, toggled } from "./selectedIds";
import { useSelectingEntry } from "./useSelectingEntry";

export interface Selection<Item> {
  isSelecting: boolean;
  /** Includes filtered-out items */
  selected: Item[];
  isSelected: (id: string) => boolean;
  /** Whether every item the filter shows is selected */
  isAllSelected: boolean;
  start: (id?: string) => void;
  end: () => void;
  /** Stable identity, so a tap rerenders only its row */
  toggle: (id: string) => void;
  toggleAll: () => void;
}

/** shown is what the filter leaves of items, including ones not drawn yet */
export function useSelection<Item extends { id: string }>(items: Item[], shown: Item[], isEnabled: boolean): Selection<Item> {
  const entry = useSelectingEntry(isEnabled);
  const { id: selectionId, end } = entry;
  // Tied to the selection id so an old one never shows in the next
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
    // A sheet or menu that closes with Escape keeps the key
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
