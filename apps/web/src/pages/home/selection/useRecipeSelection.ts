import type { SelectedIds } from "./selectedIds";
import type { RecipeOverview } from "@/models/recipe";
import { useCallback, useEffect, useMemo, useState } from "react";
import { allToggled, areAllSelected, nothingSelected, toggled } from "./selectedIds";
import { useSelectingEntry } from "./useSelectingEntry";

export interface RecipeSelection {
  isSelecting: boolean;
  /** The selected recipes that are still there, whether the filter shows them or not */
  selected: RecipeOverview[];
  isSelected: (id: string) => boolean;
  /** Every recipe the filter shows is selected */
  isAllSelected: boolean;
  /** Starts with nothing selected, or with one recipe */
  start: (recipeId?: string) => void;
  end: () => void;
  /** Stays the same function, so a tap draws only the row it is on */
  toggle: (recipeId: string) => void;
  /** Selects all recipes the filter shows, or none when they all are */
  toggleAll: () => void;
}

/** Selecting several recipes of a list. `shown` is what the filter leaves of `recipes`, the ones not drawn yet included. */
export function useRecipeSelection(recipes: RecipeOverview[], shown: RecipeOverview[], isEnabled: boolean): RecipeSelection {
  const entry = useSelectingEntry(isEnabled);
  const { id, end } = entry;
  // With the id of its selection, so an earlier one never shows in the next
  const [chosen, setChosen] = useState<{ id: string; ids: SelectedIds } | null>(null);
  const ids = chosen && chosen.id === id ? chosen.ids : nothingSelected;

  const change = useCallback(
    (update: (ids: SelectedIds) => SelectedIds) => {
      if (id === undefined) return;
      setChosen((current) => ({ id, ids: update(current?.id === id ? current.ids : nothingSelected) }));
    },
    [id]
  );
  const toggle = useCallback((recipeId: string) => change((current) => toggled(current, recipeId)), [change]);

  const start = (recipeId?: string) => {
    const newId = entry.start();
    if (newId) setChosen({ id: newId, ids: new Set(recipeId ? [recipeId] : []) });
  };

  const isSelecting = id !== undefined;
  useEffect(() => {
    if (!isSelecting) return;
    // A sheet or a menu that closes with Escape keeps the key to itself
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && end();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSelecting, end]);

  const selected = useMemo(() => (ids.size === 0 ? [] : recipes.filter((recipe) => ids.has(recipe.id))), [recipes, ids]);
  const shownIds = useMemo(() => shown.map((recipe) => recipe.id), [shown]);
  return {
    isSelecting,
    selected,
    isSelected: (recipeId) => ids.has(recipeId),
    isAllSelected: areAllSelected(ids, shownIds),
    start,
    end,
    toggle,
    toggleAll: () => change((current) => allToggled(current, shownIds)),
  };
}
